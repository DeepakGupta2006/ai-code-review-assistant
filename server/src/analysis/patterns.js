// Built-in rule checks for Java, C, C++, C#, Go, PHP and Rust.
// Each rule looks for a known risky or sloppy pattern in the code (comments and strings removed,
// except for the rules that need to read strings, such as hard-coded passwords).
import { strip, balancedText, lineStarts, lineAt } from '../generic/strip.js'

// A line that holds an SQL statement inside a string AND builds that string from other values
const SQL_LINE = /^[^\n]*\b(?:SELECT\b[^\n]*\bFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^\n]*$/gim
function buildsSql(line) {
  const keyword = line.search(/\b(?:SELECT|INSERT|UPDATE|DELETE)\b/i)
  const quote = line.search(/["'`]/)
  if (quote < 0 || quote > keyword) return false // the SQL words are not inside a string
  return (
    /["'`]\s*\+\s*[\w(]/.test(line) || // "..." + value
    /[\w)\]]\s*\+\s*["'`]/.test(line) || // value + "..."
    /\b(?:Sprintf|sprintf|printf|format|Format)\b[^\n]*%[sdv]/.test(line) || // format("... %s")
    /\$@?"[^"\n]*\{[^}\n]+\}/.test(line) || // C# interpolation $"...{x}..."
    /"[^"\n]*\$\w+/.test(line) || // PHP "... $x ..."
    /["']\s*\.\s*\$?\w/.test(line) // PHP "..." . $x
  )
}

const ALL = ['java', 'c', 'cpp', 'csharp', 'go', 'php', 'rust']
const C_LIKE = ['c', 'cpp']

// text: 'clean' (no comments, no strings) or 'code' (no comments, strings kept)
// once: report one finding for the file and say how many places there are
const RULES = [
  // ---- every language
  { id: 'hardcoded-secret', langs: ALL, text: 'code', category: 'security', severity: 'high',
    re: [/\b(?:password|passwd|pwd|secret|api[_-]?key|apikey|access[_-]?token|auth[_-]?token|private[_-]?key)\w*["']?\s*(?::=|=>|=|:)\s*["'][^"'\s]{4,}["']/gi],
    issue: 'A password or secret key looks like it is written in the code',
    why: 'Anyone who can read the code (or the Git history) can read the secret.',
    fix: 'Read secrets from environment variables or a secret manager, and remove this one from the history.' },
  { id: 'sql-string-building', langs: ALL, text: 'code', category: 'security', severity: 'high',
    re: [SQL_LINE], filter: buildsSql,
    issue: 'An SQL query is built by joining text together',
    why: 'If any part of the text comes from a user, they can change the query (SQL injection) and read or delete data.',
    fix: 'Use parameterized queries (placeholders such as ? or $1) and pass the values separately.' },
  { id: 'empty-catch', langs: ['java', 'csharp', 'cpp', 'php'], text: 'clean', category: 'bug', severity: 'medium', skipIfCommented: true,
    re: [/\bcatch\b\s*(?:\([^)]*\))?\s*\{\s*\}/g],
    issue: 'An error is caught and then ignored (empty catch block)',
    why: 'The program carries on as if nothing went wrong, so real problems stay hidden.',
    fix: 'Handle the error, log it, or let it travel up. At least write why it is safe to ignore.' },
  { id: 'empty-error-check', langs: ['go'], text: 'clean', category: 'bug', severity: 'medium', skipIfCommented: true,
    re: [/\bif\s+err\s*!=\s*nil\s*\{\s*\}/g],
    issue: 'An error is checked and then ignored (empty if err != nil block)',
    why: 'The program carries on after a failure, so problems stay hidden.',
    fix: 'Return the error, wrap it with context, or log it.' },

  // ---- Java
  { id: 'catch-generic-exception', langs: ['java'], text: 'clean', category: 'best_practice', severity: 'medium',
    re: [/\bcatch\s*\(\s*(?:final\s+)?(?:java\.lang\.)?(?:Exception|Throwable|RuntimeException)\s+\w+\s*\)/g],
    issue: 'A very general exception type is caught',
    why: 'Catching Exception or Throwable also catches bugs and errors you did not expect, and hides them.',
    fix: 'Catch the specific exceptions you can handle, for example IOException.' },
  { id: 'runtime-exec', langs: ['java'], text: 'clean', category: 'security', severity: 'high',
    re: [/\bRuntime\s*\.\s*getRuntime\s*\(\s*\)\s*\.\s*exec\s*\(/g, /\bnew\s+ProcessBuilder\s*\(/g],
    issue: 'The program starts another program on the computer',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Avoid running commands. If you must, pass fixed arguments as a list and never build the command from user text.' },
  { id: 'weak-hash', langs: ['java'], text: 'code', category: 'security', severity: 'high',
    re: [/MessageDigest\s*\.\s*getInstance\s*\(\s*"(?:MD5|MD2|SHA-?1)"/gi],
    issue: 'A weak hash function (MD5 or SHA-1) is used',
    why: 'These hashes are broken: attackers can create collisions and crack passwords quickly.',
    fix: 'Use SHA-256 or better for data, and bcrypt, scrypt or Argon2 for passwords.' },
  { id: 'insecure-random', langs: ['java', 'csharp'], text: 'clean', category: 'security', severity: 'low', once: true,
    re: [/\bnew\s+Random\s*\(/g],
    issue: 'Random is not secure enough for passwords, tokens or keys',
    why: 'The numbers from Random can be predicted.',
    fix: 'Use SecureRandom (Java) or RandomNumberGenerator (C#) for anything security related.' },
  { id: 'string-compare-reference', langs: ['java'], text: 'code', category: 'bug', severity: 'medium',
    re: [/(?:[=!]=)\s*"|"\s*[=!]=(?!=)/g],
    issue: 'Strings are compared with == or !=',
    why: 'In Java == compares whether two variables point to the same object, not whether the text is the same.',
    fix: 'Use .equals(), for example "yes".equals(answer).' },
  { id: 'unsafe-deserialization', langs: ['java'], text: 'clean', category: 'security', severity: 'high',
    re: [/\bnew\s+ObjectInputStream\s*\(/g],
    issue: 'Java object deserialization is used',
    why: 'Reading objects from untrusted data can let an attacker run code on your server.',
    fix: 'Use a data format such as JSON, or restrict the allowed classes with an ObjectInputFilter.' },
  { id: 'print-to-console', langs: ['java'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\bSystem\s*\.\s*(?:out|err)\s*\.\s*print(?:ln|f)?\s*\(/g],
    issue: 'Output is written with System.out',
    why: 'Console printing cannot be turned on or off, filtered, or sent to files like real logging.',
    fix: 'Use a logger (java.util.logging, SLF4J) for messages in real programs.' },
  { id: 'print-stack-trace', langs: ['java'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\.\s*printStackTrace\s*\(\s*\)/g],
    issue: 'printStackTrace() is used',
    why: 'It prints to the console only, and the error is not really handled.',
    fix: 'Log the exception with a logger, or handle it.' },

  // ---- C and C++
  { id: 'gets-unsafe', langs: C_LIKE, text: 'clean', category: 'security', severity: 'critical',
    re: [/(?<![\w.])gets\s*\(/g],
    issue: 'gets() is used',
    why: 'gets() cannot limit how much it reads, so any long input overwrites memory (buffer overflow). It was removed from the C standard.',
    fix: 'Use fgets(buffer, sizeof buffer, stdin).' },
  { id: 'unsafe-string-function', langs: C_LIKE, text: 'clean', category: 'security', severity: 'high',
    re: [/(?<![\w.])(?:strcpy|strcat|sprintf|vsprintf|wcscpy|wcscat)\s*\(/g],
    issue: 'A string function that does not check the size is used',
    why: 'These functions copy as much as they are given, so long input overflows the buffer and can let an attacker take control.',
    fix: 'Use snprintf, strncpy/strncat with a correct size, or (in C++) std::string.' },
  { id: 'scanf-unbounded', langs: C_LIKE, text: 'code', category: 'security', severity: 'high',
    re: [/(?<![\w.])[fs]?scanf\s*\([^;]*%s/g],
    issue: 'scanf reads a string with no length limit',
    why: '%s keeps reading until a space, so a long input overflows the buffer.',
    fix: 'Give a width, for example scanf("%49s", name) for a 50 character buffer, or use fgets.' },
  { id: 'system-call', langs: C_LIKE.concat(['php']), text: 'clean', category: 'security', severity: 'medium',
    re: [/(?<![\w.>:$])system\s*\(/g],
    issue: 'system() runs a shell command',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Avoid the shell. Use the library function for the job, or exec with fixed arguments.' },
  { id: 'format-string', langs: C_LIKE, text: 'clean', category: 'security', severity: 'medium',
    re: [/(?<![\w.])printf\s*\(\s*[A-Za-z_]\w*\s*\)/g],
    issue: 'printf is called with a variable as the format',
    why: 'If the text contains % signs it is read as a format, which can leak or overwrite memory.',
    fix: 'Write printf("%s", text) instead of printf(text).' },
  { id: 'weak-random', langs: C_LIKE, text: 'clean', category: 'security', severity: 'low', once: true,
    re: [/(?<![\w.])rand\s*\(\s*\)/g],
    issue: 'rand() is not a secure random number generator',
    why: 'The numbers can be predicted, so they are not safe for passwords, tokens or keys.',
    fix: 'Use a secure source (getrandom, /dev/urandom) for security. For games, <random> in C++ is better than rand().' },
  { id: 'no-error-check-conversion', langs: C_LIKE, text: 'clean', category: 'bug', severity: 'low', once: true,
    re: [/(?<![\w.])(?:atoi|atol|atof)\s*\(/g],
    issue: 'atoi, atol or atof cannot report bad input',
    why: 'They return 0 for text that is not a number, so you cannot tell "0" from a mistake.',
    fix: 'Use strtol or strtod and check the end pointer and errno.' },
  { id: 'alloca-or-tmpnam', langs: C_LIKE, text: 'clean', category: 'security', severity: 'medium',
    re: [/(?<![\w.])(?:alloca|tmpnam|mktemp|tempnam)\s*\(/g],
    issue: 'A function that is unsafe by design is used',
    why: 'alloca can overflow the stack, and tmpnam/mktemp/tempnam create names that other programs can hijack.',
    fix: 'Use malloc (and free it), or mkstemp for temporary files.' },
  { id: 'goto-statement', langs: C_LIKE, text: 'clean', category: 'readability', severity: 'low', once: true,
    re: [/\bgoto\b/g],
    issue: 'goto is used',
    why: 'goto makes the order of execution hard to follow.',
    fix: 'Use loops, break/continue, early returns or small functions.' },
  { id: 'raw-new', langs: ['cpp'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\bnew\s+[A-Za-z_][\w:<>,\s*]*\s*[([{;]/g],
    issue: 'Memory is allocated with raw new',
    why: 'Every new needs exactly one delete. Forgetting it leaks memory, and doing it twice crashes.',
    fix: 'Use std::make_unique / std::make_shared, or containers such as std::vector.' },
  { id: 'using-namespace-std', langs: ['cpp'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\busing\s+namespace\s+std\s*;/g],
    issue: '"using namespace std;" is used',
    why: 'It pulls every name from the standard library into your code, which causes clashes in bigger programs.',
    fix: 'Write std:: before the names you use, or use "using std::cout;" for single names.' },
  { id: 'use-nullptr', langs: ['cpp'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\bNULL\b/g],
    issue: 'NULL is used instead of nullptr',
    why: 'NULL is really the number 0, which can pick the wrong overloaded function.',
    fix: 'Use nullptr.' },

  // ---- C#
  { id: 'catch-generic-exception', langs: ['csharp'], text: 'clean', category: 'best_practice', severity: 'medium',
    re: [/\bcatch\s*(?:\(\s*(?:System\.)?Exception\s*\w*\s*\))?\s*(?:when\s*\([^)]*\)\s*)?\{/g],
    issue: 'All exceptions are caught',
    why: 'Catching every exception also catches bugs you did not expect, and hides them.',
    fix: 'Catch the specific exception types you can handle, for example IOException.' },
  { id: 'process-start', langs: ['csharp'], text: 'clean', category: 'security', severity: 'medium',
    re: [/\bProcess\s*\.\s*Start\s*\(/g],
    issue: 'The program starts another program on the computer',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Pass fixed arguments, never build the command from user text, and turn UseShellExecute off.' },
  { id: 'weak-hash', langs: ['csharp'], text: 'clean', category: 'security', severity: 'high',
    re: [/\b(?:MD5|SHA1)(?:CryptoServiceProvider|Managed|Cng)?\s*\.\s*Create\s*\(/g, /\bnew\s+(?:MD5|SHA1)(?:CryptoServiceProvider|Managed|Cng)\s*\(/g],
    issue: 'A weak hash function (MD5 or SHA-1) is used',
    why: 'These hashes are broken: attackers can create collisions and crack passwords quickly.',
    fix: 'Use SHA256 or better for data, and a password hasher (PBKDF2, bcrypt, Argon2) for passwords.' },
  { id: 'binary-formatter', langs: ['csharp'], text: 'clean', category: 'security', severity: 'high',
    re: [/\bBinaryFormatter\b/g],
    issue: 'BinaryFormatter is used',
    why: 'Reading data with BinaryFormatter can let an attacker run code. Microsoft has removed it from modern .NET.',
    fix: 'Use System.Text.Json or another safe format.' },
  { id: 'blocking-on-async', langs: ['csharp'], text: 'clean', category: 'bug', severity: 'medium',
    re: [/\)\s*\.\s*(?:Result\b|Wait\s*\(\s*\))/g, /\.\s*GetAwaiter\s*\(\s*\)\s*\.\s*GetResult\s*\(/g],
    issue: 'The code waits for an async task with .Result or .Wait()',
    why: 'Blocking on a task can freeze the program (a deadlock) and wastes a thread.',
    fix: 'Make the method async and use await.' },

  // ---- Go
  { id: 'ignored-error', langs: ['go'], text: 'clean', category: 'bug', severity: 'medium',
    re: [/(?:^|[\s;{])(?:\w+\s*,\s*)?_\s*:?=\s*[\w.]+(?:\[[^\]\n]*\])?\s*\(/gm],
    issue: 'A returned value (often an error) is thrown away with _',
    why: 'If the call fails, the program carries on and the real problem shows up somewhere else.',
    fix: 'Keep the error and check it: if err != nil { return err }.' },
  { id: 'panic-call', langs: ['go'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/(?<![\w.])panic\s*\(/g],
    issue: 'panic is used',
    why: 'panic stops the whole program, unless it is recovered. Normal errors should be returned.',
    fix: 'Return an error value instead.' },
  { id: 'exec-command', langs: ['go'], text: 'clean', category: 'security', severity: 'medium',
    re: [/\bexec\s*\.\s*Command(?:Context)?\s*\(/g],
    issue: 'The program starts another program on the computer',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Pass fixed arguments, and never build the command from user text.' },
  { id: 'weak-hash', langs: ['go'], text: 'clean', category: 'security', severity: 'high',
    re: [/\b(?:md5|sha1)\s*\.\s*(?:New|Sum)\s*\(/g],
    issue: 'A weak hash function (MD5 or SHA-1) is used',
    why: 'These hashes are broken: attackers can create collisions and crack passwords quickly.',
    fix: 'Use crypto/sha256 or better, and bcrypt or argon2 for passwords.' },
  { id: 'tls-verify-off', langs: ['go'], text: 'clean', category: 'security', severity: 'high',
    re: [/\bInsecureSkipVerify\s*:\s*true/g],
    issue: 'Certificate checking is turned off (InsecureSkipVerify)',
    why: 'Anyone on the network can pretend to be the server and read or change the traffic.',
    fix: 'Remove it and trust the proper certificate authorities.' },
  { id: 'math-rand', langs: ['go'], text: 'code', category: 'security', severity: 'low', once: true,
    re: [/"math\/rand"/g],
    issue: 'math/rand is imported',
    why: 'math/rand numbers can be predicted, so they are not safe for passwords, tokens or keys.',
    fix: 'Use crypto/rand for anything security related.' },
  { id: 'http-no-timeout', langs: ['go'], text: 'clean', category: 'performance', severity: 'low', once: true,
    re: [/\bhttp\s*\.\s*(?:Get|Post|Head|PostForm)\s*\(/g],
    issue: 'The default HTTP client has no timeout',
    why: 'A slow or silent server can make this call wait forever.',
    fix: 'Create an http.Client{Timeout: 10 * time.Second} and use it.' },

  // ---- PHP
  { id: 'eval-call', langs: ['php'], text: 'clean', category: 'security', severity: 'critical',
    re: [/(?<![\w$>:])eval\s*\(/g],
    issue: 'eval() runs text as PHP code',
    why: 'If any part of the text comes from a user, they can run their own code on your server.',
    fix: 'Remove eval. Use arrays, functions or json_decode instead.' },
  { id: 'command-execution', langs: ['php'], text: 'clean', category: 'security', severity: 'high',
    re: [/(?<![\w$>:])(?:shell_exec|exec|passthru|popen|proc_open)\s*\(/g],
    issue: 'The program starts another program on the computer',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Avoid running commands. Use escapeshellarg() on every value if you must.' },
  { id: 'unserialize-call', langs: ['php'], text: 'clean', category: 'security', severity: 'high',
    re: [/(?<![\w$>:])unserialize\s*\(/g],
    issue: 'unserialize() is used',
    why: 'Unserializing data from a user can let an attacker run code (object injection).',
    fix: 'Use json_decode, or pass ["allowed_classes" => false].' },
  { id: 'include-user-input', langs: ['php'], text: 'clean', category: 'security', severity: 'critical',
    re: [/\b(?:include|require)(?:_once)?\b[^;\n]*\$_(?:GET|POST|REQUEST|COOKIE)/g],
    issue: 'A file to include is chosen from user input',
    why: 'An attacker can make your server run any file, or a file from another website.',
    fix: 'Pick the file from a fixed list of allowed names.' },
  { id: 'sql-from-user-input', langs: ['php'], text: 'clean', category: 'security', severity: 'critical',
    re: [/\b(?:mysql_query|mysqli_query|pg_query|query)\s*\([^;\n]*\$_(?:GET|POST|REQUEST|COOKIE)/g],
    issue: 'User input goes straight into a database query',
    why: 'An attacker can change the query (SQL injection) and read or delete your data.',
    fix: 'Use prepared statements: $stmt = $pdo->prepare("... WHERE id = ?"); $stmt->execute([$id]);' },
  { id: 'echo-user-input', langs: ['php'], text: 'clean', category: 'security', severity: 'high',
    re: [/\b(?:echo|print)\b[^;\n]*\$_(?:GET|POST|REQUEST|COOKIE)/g],
    issue: 'User input is printed without escaping',
    why: 'An attacker can put a script in the input and it runs in other visitors\' browsers (XSS).',
    fix: 'Wrap it in htmlspecialchars($value, ENT_QUOTES, "UTF-8").' },
  { id: 'extract-user-input', langs: ['php'], text: 'clean', category: 'security', severity: 'high',
    re: [/\bextract\s*\(\s*\$_(?:GET|POST|REQUEST|COOKIE)/g],
    issue: 'extract() turns user input into variables',
    why: 'An attacker can overwrite any variable in your code by choosing the field names.',
    fix: 'Read only the fields you expect, one by one.' },
  { id: 'weak-hash', langs: ['php'], text: 'clean', category: 'security', severity: 'medium',
    re: [/(?<![\w$>:])(?:md5|sha1)\s*\(/g],
    issue: 'A weak hash function (MD5 or SHA-1) is used',
    why: 'These hashes are broken, and they are far too fast to store passwords safely.',
    fix: 'Use password_hash() and password_verify() for passwords, and hash("sha256", ...) for data.' },
  { id: 'old-mysql-api', langs: ['php'], text: 'clean', category: 'best_practice', severity: 'high',
    re: [/(?<![\w$>:])mysql_(?:connect|query|fetch_\w+|escape_string|select_db|num_rows)\s*\(/g],
    issue: 'The old mysql_* functions are used',
    why: 'They were removed in PHP 7, so the code will not run on any current PHP version.',
    fix: 'Use PDO or mysqli with prepared statements.' },
  { id: 'error-suppression', langs: ['php'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/(?<![\w])@\s*(?:\$|[A-Za-z_]\w*\s*\()/g],
    issue: 'Errors are hidden with the @ operator',
    why: 'The @ operator silences warnings, so real problems become invisible.',
    fix: 'Check the result of the call and handle the failure.' },

  // ---- Rust
  { id: 'unwrap-call', langs: ['rust'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\.\s*unwrap\s*\(\s*\)/g],
    issue: 'unwrap() is used',
    why: 'unwrap() crashes the program (a panic) when the value is None or an error.',
    fix: 'Handle the case with match, if let, the ? operator, or unwrap_or / unwrap_or_else.' },
  { id: 'unsafe-block', langs: ['rust'], text: 'clean', category: 'security', severity: 'medium',
    re: [/\bunsafe\s*(?:\{|fn\b|impl\b|trait\b)/g],
    issue: 'unsafe code is used',
    why: 'Inside unsafe, the compiler no longer checks memory safety, so mistakes can cause crashes and security holes.',
    fix: 'Use safe Rust if you can. If not, keep the unsafe part tiny and explain why it is correct.' },
  { id: 'unfinished-macro', langs: ['rust'], text: 'clean', category: 'bug', severity: 'medium',
    re: [/\b(?:todo|unimplemented)!\s*[([{]/g],
    issue: 'Code is marked as not finished (todo! or unimplemented!)',
    why: 'This code crashes when it runs.',
    fix: 'Write the missing code.' },
  { id: 'panic-macro', langs: ['rust'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\bpanic!\s*[([{]/g],
    issue: 'panic! is used',
    why: 'panic! crashes the program. Normal errors should be returned.',
    fix: 'Return a Result and let the caller decide.' },
  { id: 'transmute-call', langs: ['rust'], text: 'clean', category: 'security', severity: 'high',
    re: [/\btransmute\s*(?:::\s*<[^>]*>)?\s*\(/g],
    issue: 'mem::transmute is used',
    why: 'transmute reinterprets memory as another type. A wrong guess causes undefined behaviour.',
    fix: 'Use a safe conversion such as From/Into, TryFrom or to_ne_bytes.' },
  { id: 'process-command', langs: ['rust'], text: 'clean', category: 'security', severity: 'medium',
    re: [/\bCommand\s*::\s*new\s*\(/g],
    issue: 'The program starts another program on the computer',
    why: 'If part of the command comes from a user, they can run their own commands.',
    fix: 'Pass fixed arguments with .arg(), and never build the command from user text.' },
  { id: 'debug-macro', langs: ['rust'], text: 'clean', category: 'best_practice', severity: 'low', once: true,
    re: [/\bdbg!\s*[([{]/g],
    issue: 'dbg! is left in the code',
    why: 'dbg! is for debugging and prints to the error output.',
    fix: 'Remove it before sharing the code.' },
]

const MAX_PER_RULE = 12

function make(rule, line, count) {
  const place = rule.once && count > 1 ? ` (${count} places in this file)` : ''
  return {
    source: 'builtin',
    rule: rule.id,
    category: rule.category,
    severity: rule.severity,
    issue: rule.issue + place,
    explanation: rule.why,
    suggested_fix: rule.fix,
    line_number: line,
  }
}

// Checks one file. Brackets that do not match are reported as a syntax error.
export async function runPatterns(code, language) {
  const { clean: stripped, noComments } = strip(code, language)
  const { clean, problem } = balancedText(stripped, ['c', 'cpp', 'csharp'].includes(language))
  const starts = lineStarts(code)
  const findings = []

  if (problem) {
    findings.push({
      source: 'builtin',
      rule: 'syntax-error',
      category: 'syntax',
      severity: 'critical',
      issue: `Syntax problem: ${problem.message}`,
      explanation: 'The brackets do not match, so the code will not compile.',
      suggested_fix: 'Check the brackets and braces near this line, and the lines above it.',
      line_number: problem.line,
    })
  }

  for (const rule of RULES) {
    if (!rule.langs.includes(language)) continue
    const text = rule.text === 'code' ? noComments : clean
    const seen = new Set()
    for (const source of rule.re) {
      const re = new RegExp(source.source, source.flags.includes('g') ? source.flags : source.flags + 'g')
      let m
      while ((m = re.exec(text))) {
        if (m[0] === '') { re.lastIndex++; continue }
        if (rule.filter && !rule.filter(m[0])) continue
        // an "empty" block that holds a comment explaining why is on purpose
        if (rule.skipIfCommented && /\/\/|\/\*|#/.test(code.slice(m.index, m.index + m[0].length))) continue
        // a match can start on blank space before the real code, so use the first visible character
        const lead = m[0].length - m[0].trimStart().length
        seen.add(lineAt(starts, m.index + lead))
        if (seen.size >= 200) break
      }
    }
    if (seen.size === 0) continue
    const lines = [...seen].sort((a, b) => a - b)
    if (rule.once) findings.push(make(rule, lines[0], lines.length))
    else for (const line of lines.slice(0, MAX_PER_RULE)) findings.push(make(rule, line, 1))
  }
  return findings
}

export const PATTERN_RULE_COUNT = RULES.length
