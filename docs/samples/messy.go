package main

import (
	"fmt"
	"math/rand"
	"net/http"
	"os/exec"
)

func divide(a, b int) int {
	if b == 0 {
		panic("division by zero")
	}
	return a / b
}

func fetch(url string) string {
	resp, _ := http.Get(url)
	defer resp.Body.Close()
	return resp.Status
}

func run(arg string) {
	out, _ := exec.Command("sh", "-c", arg).Output()
	fmt.Println(string(out), rand.Intn(10), divide(4, 2))
	for i := 0; i < 3; i++ {
		if i%2 == 0 {
			fmt.Println(i)
		}
	}
}

func main() {
	run("ls")
	fmt.Println(fetch("https://example.com"))
}
