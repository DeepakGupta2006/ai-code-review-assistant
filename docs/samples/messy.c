#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int add(int a, int b) {
    return a + b;
}

int classify(int n) {
    if (n < 0) {
        return -1;
    } else if (n == 0) {
        return 0;
    }
    for (int i = 0; i < n; i++) {
        if (i % 2 == 0 && i > 5) {
            return i;
        }
    }
    return 1;
}

int main(void) {
    char name[16];
    char buf[8];
    gets(name);
    strcpy(buf, name);
    printf(name);
    system("ls");
    char *p = malloc(100);
    printf("%d\n", add(1, 2));
    return 0;
}
