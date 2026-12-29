use std::process::Command;

fn parse(input: &str) -> i32 {
    input.trim().parse().unwrap()
}

fn classify(n: i32) -> &'static str {
    if n < 0 {
        "negative"
    } else if n == 0 {
        "zero"
    } else {
        match n {
            1 => "one",
            2 => "two",
            _ => "many",
        }
    }
}

fn risky(ptr: *const i32) -> i32 {
    unsafe { *ptr }
}

fn main() {
    let value = parse("42");
    let _ = Command::new("ls").output();
    println!("{} {}", classify(value), risky(&value));
    todo!();
}
