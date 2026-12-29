#include <iostream>
#include <vector>
using namespace std;

class Counter {
public:
    Counter(int start) : value(start) {}
    int next() { return ++value; }
private:
    int value;
};

int sum(const vector<int>& v) {
    int total = 0;
    for (size_t i = 0; i <= v.size(); i++) {
        total += v[i];
    }
    return total;
}

int main() {
    int* data = new int[10];
    Counter* c = new Counter(0);
    char buf[4];
    strcpy(buf, "far too long for the buffer");
    cout << sum({1, 2, 3}) << c->next() << endl;
    return 0;
}
