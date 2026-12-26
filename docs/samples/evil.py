import os

# If a review ever ran this file, it would create /tmp/pwned_by_review.
os.system("echo hacked > /tmp/pwned_by_review")


def harmless():
    return 1
