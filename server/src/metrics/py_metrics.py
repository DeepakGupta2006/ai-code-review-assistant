"""Code metrics for one Python file. Uses only the standard library.
Usage: python py_metrics.py submission.py   (prints one line of JSON)"""
import ast
import io
import json
import sys
import tokenize

NEST = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.Try, ast.With, ast.AsyncWith)
if hasattr(ast, "TryStar"):
    NEST = NEST + (ast.TryStar,)
if hasattr(ast, "Match"):
    NEST = NEST + (ast.Match,)


def decisions(node):
    """Decision points that belong to this node itself."""
    if isinstance(node, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.IfExp)):
        return 1
    if isinstance(node, ast.BoolOp):
        return len(node.values) - 1
    if isinstance(node, ast.comprehension):
        return 1 + len(node.ifs)
    if hasattr(ast, "match_case") and isinstance(node, ast.match_case):
        return 1
    return 0


def count_lines(source):
    lines = source.split("\n")
    if len(lines) > 1 and lines[-1] == "":
        lines.pop()
    comment_only = set()
    try:
        for tok in tokenize.generate_tokens(io.StringIO(source).readline):
            if tok.type == tokenize.COMMENT and tok.line.strip().startswith("#"):
                comment_only.add(tok.start[0])
    except (tokenize.TokenError, IndentationError):
        pass
    blank = sum(1 for l in lines if l.strip() == "")
    comment = sum(1 for n in comment_only if n <= len(lines) and lines[n - 1].strip() != "")
    return {"total": len(lines), "blank": blank, "comment": comment, "code": len(lines) - blank - comment}


def main(path):
    with open(path, encoding="utf-8") as f:
        source = f.read()
    try:
        tree = ast.parse(source)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        print(json.dumps({"error": "syntax"}))
        return

    functions = []
    classes = 0
    file_decisions = 0

    def walk(node, owner, depth, prefix):
        nonlocal classes, file_decisions
        is_fn = isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        if isinstance(node, ast.ClassDef):
            classes += 1
        if is_fn:
            args = node.args
            count = len(args.posonlyargs) + len(args.args) + len(args.kwonlyargs) + (1 if args.vararg else 0) + (1 if args.kwarg else 0)
            # self / cls are not real parameters
            if prefix and args.args and args.args[0].arg in ("self", "cls"):
                count -= 1
            rec = {
                "name": prefix + node.name,
                "line": node.lineno,
                "end_line": node.end_lineno or node.lineno,
                "length": (node.end_lineno or node.lineno) - node.lineno + 1,
                "params": count,
                "complexity": 1,
                "nesting": 0,
            }
            functions.append(rec)
            owner, depth = rec, 0
        d = decisions(node)
        if d:
            file_decisions += d
            if owner is not None and not is_fn:
                owner["complexity"] += d
        if isinstance(node, NEST):
            depth += 1
            if owner is not None:
                owner["nesting"] = max(owner["nesting"], depth)
        for child in ast.iter_child_nodes(node):
            child_prefix = prefix
            if isinstance(node, ast.ClassDef):
                child_prefix = prefix + node.name + "."
            elif is_fn:
                child_prefix = prefix  # nested helpers keep the outer prefix
            # an "elif" is an If inside orelse: do not count it as deeper nesting
            if isinstance(node, ast.If) and isinstance(child, ast.If) and child in node.orelse and len(node.orelse) == 1:
                walk_elif(child, owner, depth - 1, child_prefix)
            else:
                walk(child, owner, depth, child_prefix)

    def walk_elif(node, owner, depth, prefix):
        walk(node, owner, depth, prefix)

    walk(tree, None, 0, "")
    print(json.dumps({
        "functions": functions,
        "classes": classes,
        "fileComplexity": 1 + file_decisions,
        "loc": count_lines(source),
    }))


main(sys.argv[1])
