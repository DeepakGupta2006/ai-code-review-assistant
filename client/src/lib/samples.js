export const samples = {
  javascript: `function add(a, b) {
  var unused = 5;
  return a + b
}

console.log(add(1, 2));
console.log(total);
`,
  python: `import os
import sys

def add(a, b):
    unused = 5
    return a + b

print(add(1, 2))
print(total)
`,
  typescript: `var total = 0

function add(a: any, b: any): number {
  let unused = 5
  return a + b
}

console.log(add(1, 2) == 3)
`,
  java: `public class Main {
    static final String PASSWORD = "hunter2-secret";

    static int add(int a, int b) {
        return a + b;
    }

    public static void main(String[] args) {
        String name = args.length > 0 ? args[0] : "";
        if (name == "admin") {
            System.out.println("welcome");
        }
        try {
            System.out.println(add(1, 2));
        } catch (Exception e) {
        }
    }
}
`,
  c: `#include <stdio.h>
#include <string.h>

int add(int a, int b) {
    return a + b;
}

int main(void) {
    char name[8];
    char copy[8];
    gets(name);
    strcpy(copy, name);
    printf("%d\\n", add(1, 2));
    return 0;
}
`,
  cpp: `#include <iostream>
#include <vector>
using namespace std;

int sum(const vector<int>& v) {
    int total = 0;
    for (size_t i = 0; i <= v.size(); i++) {
        total += v[i];
    }
    return total;
}

int main() {
    int* data = new int[10];
    cout << sum({1, 2, 3}) << endl;
    return 0;
}
`,
  csharp: `using System;
using System.Diagnostics;

public class Program
{
    const string ApiKey = "abcd-1234-secret";

    static int Add(int a, int b)
    {
        return a + b;
    }

    static void Main()
    {
        try
        {
            Process.Start("notepad");
            Console.WriteLine(Add(1, 2));
        }
        catch (Exception)
        {
        }
    }
}
`,
  go: `package main

import (
	"fmt"
	"net/http"
)

func add(a, b int) int {
	return a + b
}

func main() {
	resp, _ := http.Get("https://example.com")
	fmt.Println(resp.Status, add(1, 2))
	if add(1, 1) == 3 {
		panic("math is broken")
	}
}
`,
  php: `<?php
$password = "supersecret123";

function login($user) {
    $id = $_GET['id'];
    $result = mysql_query("SELECT * FROM users WHERE id = " . $id);
    echo $_GET['name'];
    if (md5($user) == $password) {
        return true;
    }
    return false;
}
`,
  rust: `fn add(a: i32, b: i32) -> i32 {
    a + b
}

fn parse(input: &str) -> i32 {
    input.trim().parse().unwrap()
}

fn main() {
    let value = parse("42");
    println!("{}", add(value, 1));
    todo!();
}
`,
}
