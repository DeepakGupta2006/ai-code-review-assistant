import os, sys
import json

PASSWORD = "admin123"


def run(cmd):
    import subprocess
    try:
        return subprocess.call(cmd, shell=True)
    except:
        pass


def add(a, b):
    result = a + b
    return a + b
