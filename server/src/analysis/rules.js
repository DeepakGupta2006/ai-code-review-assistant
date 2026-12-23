// Plain-language help for the most common rules. Anything not listed gets a generic message.
export const RULE_HELP = {
  'no-undef': {
    why: 'This name is used but never defined or imported, so the code will crash when it runs.',
    fix: 'Define the variable, or import it at the top of the file.',
  },
  'no-unused-vars': {
    why: 'A variable is created but never used. It adds noise and may hide a mistake.',
    fix: 'Delete the variable, or use it.',
  },
  'no-unreachable': {
    why: 'This code can never run because it comes after a return, throw or break.',
    fix: 'Remove the dead code, or move it before the return.',
  },
  'no-dupe-keys': {
    why: 'The same key appears twice in an object. The second value silently replaces the first.',
    fix: 'Remove or rename one of the duplicate keys.',
  },
  'no-redeclare': {
    why: 'The same variable is declared more than once in the same scope.',
    fix: 'Declare it once and reuse it.',
  },
  'no-cond-assign': {
    why: 'An assignment (=) inside a condition is usually a typo for a comparison (===).',
    fix: 'Use === to compare values.',
  },
  'no-empty': {
    why: 'An empty block does nothing and often means unfinished code.',
    fix: 'Add the missing code or remove the block.',
  },
  eqeqeq: {
    why: '== converts types before comparing, which gives surprising results such as 0 == "".',
    fix: 'Use === and !== instead.',
  },
  'prefer-const': {
    why: 'This variable is never reassigned, so it can be declared as a constant.',
    fix: 'Change let to const.',
  },
  'no-var': {
    why: 'var has confusing scoping rules and has been replaced by let and const.',
    fix: 'Use const, or let if the value changes.',
  },
  'security/detect-eval-with-expression': {
    why: 'eval runs text as code. If any part comes from a user, an attacker can run their own code.',
    fix: 'Avoid eval. Use JSON.parse for data, or a lookup object for choices.',
  },
  'react/jsx-no-undef': {
    why: 'A component is used in JSX but never imported or defined.',
    fix: 'Import the component at the top of the file.',
  },
  'unused-import': {
    why: 'A module is imported but never used. It slows loading and clutters the file.',
    fix: 'Remove the import.',
  },
  'unused-variable': {
    why: 'A variable is created but never used.',
    fix: 'Delete the variable, or use it.',
  },
  'unused-argument': {
    why: 'A function parameter is never used.',
    fix: 'Remove the parameter, or rename it to start with an underscore.',
  },
  'undefined-variable': {
    why: 'This name is used but never defined or imported, so Python will raise a NameError.',
    fix: 'Define the variable, or import it before use.',
  },
  'syntax-error': {
    why: 'Python cannot read this line, so the program will not run at all.',
    fix: 'Fix the syntax: check brackets, colons and indentation near this line.',
  },
  'line-too-long': {
    why: 'Very long lines are hard to read and review.',
    fix: 'Break the line into shorter ones.',
  },
  'trailing-whitespace': {
    why: 'Spaces at the end of a line are invisible and create noisy changes.',
    fix: 'Delete the trailing spaces.',
  },
  'invalid-name': {
    why: 'The name does not follow Python naming style (snake_case for variables and functions).',
    fix: 'Rename it, for example total_price instead of totalPrice.',
  },
  'dangerous-default-value': {
    why: 'A list or dict used as a default argument is shared between all calls.',
    fix: 'Use None as the default and create the list inside the function.',
  },
  'redefined-builtin': {
    why: 'This name hides a built-in Python function, which can cause confusing bugs.',
    fix: 'Choose a different name.',
  },
  'broad-exception-caught': {
    why: 'Catching every exception can hide real bugs.',
    fix: 'Catch the specific exception you expect.',
  },
  'bare-except': {
    why: 'A bare except also catches Ctrl+C and system exits, and hides bugs.',
    fix: 'Catch a specific exception, for example except ValueError.',
  },
  B101: { why: 'assert statements are removed when Python runs with optimisation, so they are not safe for checks.', fix: 'Use an if statement and raise an exception.' },
  B102: { why: 'exec runs text as code, which is dangerous with untrusted input.', fix: 'Avoid exec.' },
  B105: { why: 'A password or secret appears to be written directly in the code.', fix: 'Read secrets from environment variables.' },
  B106: { why: 'A password or secret appears to be passed as a fixed value.', fix: 'Read secrets from environment variables.' },
  B107: { why: 'A default password or secret value is set in the code.', fix: 'Read secrets from environment variables.' },
  B307: { why: 'eval runs text as code, which is dangerous with untrusted input.', fix: 'Use ast.literal_eval for data.' },
  B311: { why: 'The random module is not secure enough for passwords, tokens or keys.', fix: 'Use the secrets module for anything security related.' },
  B602: { why: 'Running shell commands built from text can let attackers inject commands.', fix: 'Pass the command as a list and avoid shell=True.' },
  B608: { why: 'Building SQL by joining strings allows SQL injection.', fix: 'Use parameterized queries.' },
  duplicate: {
    why: 'The same block of code appears more than once. A bug fixed in one copy stays in the other.',
    fix: 'Move the repeated code into one function and call it from both places.',
  },
  formatting: {
    why: 'Consistent formatting makes code easier to read and review.',
    fix: 'Run: npx prettier --write yourfile.js',
  },
}
