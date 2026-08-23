export const CODING_QUESTIONS = [
  {
    id: "net-pay-calculator",
    title: "1. Calculate Net Pay & Return Signature",
    difficulty: "Easy",
    category: "Functions & Scope",
    language: "python",
    tags: ["Functions", "Return Values", "Math"],
    description: `Write a function \`calculate_net_pay(gross_salary, tax_rate_percent)\` that calculates and **returns** the net take-home salary after deducting tax.

Formula:
\`net_pay = gross_salary - (gross_salary * (tax_rate_percent / 100))\`

**Requirements:**
- Return the computed numeric value.
- Do NOT simply \`print()\` the result inside the function.`,
    examples: [
      {
        input: "calculate_net_pay(5000, 20)",
        output: "4000.0",
        explanation: "20% tax on 5000 is 1000. Net take-home = 5000 - 1000 = 4000.0",
      },
      {
        input: "calculate_net_pay(120000, 15)",
        output: "102000.0",
        explanation: "15% tax on 120000 is 18000. Net take-home = 102000.0",
      },
    ],
    constraints: [
      "gross_salary >= 0",
      "0 <= tax_rate_percent <= 100",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "Make sure you use the 'return' keyword to send the calculated result back to the caller instead of 'print()'.",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "First compute tax_deduction = gross_salary * (tax_rate_percent / 100), then subtract it from gross_salary and return the remainder.",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "Check if tax_rate_percent is 0 (net pay equals gross_salary) or 100 (net pay equals 0.0).",
      },
    ],
    starter_code: `def calculate_net_pay(gross_salary, tax_rate_percent):
    # Write your code here
    pass

# Test your code below:
print(calculate_net_pay(5000, 20))
`,
    test_cases: [
      {
        name: "Standard Bracket",
        invocation: "calculate_net_pay(5000, 20)",
        expected: "4000.0",
      },
      {
        name: "Higher Bracket (15% on 120k)",
        invocation: "calculate_net_pay(120000, 15)",
        expected: "102000.0",
      },
      {
        name: "Zero Tax Rate (0%)",
        invocation: "calculate_net_pay(8000, 0)",
        expected: "8000.0",
      },
      {
        name: "Full Tax Rate (100%)",
        invocation: "calculate_net_pay(2500, 100)",
        expected: "0.0",
      },
    ],
  },
  {
    id: "even-squares-filter",
    title: "2. Even Squares List Comprehension",
    difficulty: "Medium",
    category: "Lists & Comprehensions",
    language: "python",
    tags: ["List Comprehensions", "Filtering", "Loops"],
    description: `Write a function \`even_squares(numbers)\` that takes a list of integers and returns a new list containing the **squares of only the even numbers**, in their original relative order.`,
    examples: [
      {
        input: "even_squares([1, 2, 3, 4, 5, 6])",
        output: "[4, 16, 36]",
        explanation: "Even numbers are 2, 4, 6. Their squares are 2^2=4, 4^2=16, 6^2=36.",
      },
      {
        input: "even_squares([7, 9, 11])",
        output: "[]",
        explanation: "There are no even numbers, so the returned list is empty.",
      },
    ],
    constraints: [
      "0 <= len(numbers) <= 1000",
      "-1000 <= numbers[i] <= 1000",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "You can check if an integer 'n' is even using the modulo operator: 'n % 2 == 0'.",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "A Python list comprehension follows the syntax: [n ** 2 for n in numbers if n % 2 == 0].",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "Make sure negative even numbers like -4 are also squared to positive 16 (since (-4) % 2 == 0).",
      },
    ],
    starter_code: `def even_squares(numbers):
    # Return a list of squares for all even numbers
    return [n ** 2 for n in numbers if n % 2 == 0]

# Test your code:
print(even_squares([1, 2, 3, 4, 5, 6]))
`,
    test_cases: [
      {
        name: "Standard Mixed List",
        invocation: "even_squares([1, 2, 3, 4, 5, 6])",
        expected: "[4, 16, 36]",
      },
      {
        name: "All Odds",
        invocation: "even_squares([1, 3, 5, 7, 9])",
        expected: "[]",
      },
      {
        name: "All Evens with Zero",
        invocation: "even_squares([0, 2, 10])",
        expected: "[0, 4, 100]",
      },
      {
        name: "Negative Evens",
        invocation: "even_squares([-4, -2, 3, 5])",
        expected: "[16, 4]",
      },
    ],
  },
  {
    id: "two-sum",
    title: "3. Two Sum Target Finder",
    difficulty: "Easy",
    category: "Arrays & Hash Maps",
    language: "python",
    tags: ["Hash Map", "Lookup", "Algorithms"],
    description: `Given a list of integers \`nums\` and an integer \`target\`, return the **indices** of the two numbers such that they add up to \`target\`.

You may assume that each input has **exactly one solution**, and you may not use the same element twice. Return the indices as a sorted list \`[i, j]\`.`,
    examples: [
      {
        input: "two_sum([2, 7, 11, 15], 9)",
        output: "[0, 1]",
        explanation: "Because nums[0] + nums[1] == 2 + 7 == 9, return [0, 1].",
      },
      {
        input: "two_sum([3, 2, 4], 6)",
        output: "[1, 2]",
        explanation: "Because nums[1] + nums[2] == 2 + 4 == 6, return [1, 2].",
      },
    ],
    constraints: [
      "2 <= len(nums) <= 10^4",
      "-10^9 <= nums[i] <= 10^9",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "Instead of a nested loop (O(n^2)), use a dictionary to store previously seen numbers and their indices in O(n) time.",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "For each element num at index i, calculate complement = target - num. If complement is in seen_dict, return [seen_dict[complement], i].",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "Duplicate numbers like [3, 3] with target 6 will work naturally if you check for complement before inserting the current index.",
      },
    ],
    starter_code: `def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in seen:
            return [seen[complement], i]
        seen[num] = i
    return []

# Test:
print(two_sum([2, 7, 11, 15], 9))
`,
    test_cases: [
      {
        name: "Standard Case",
        invocation: "two_sum([2, 7, 11, 15], 9)",
        expected: "[0, 1]",
      },
      {
        name: "Target in Middle",
        invocation: "two_sum([3, 2, 4], 6)",
        expected: "[1, 2]",
      },
      {
        name: "Identical Duplicates",
        invocation: "two_sum([3, 3], 6)",
        expected: "[0, 1]",
      },
      {
        name: "Negative Numbers",
        invocation: "two_sum([-1, -2, -3, -4, -5], -8)",
        expected: "[2, 4]",
      },
    ],
  },
  {
    id: "word-frequency-counter",
    title: "4. Word Frequency Counter Dictionary",
    difficulty: "Medium",
    category: "Dictionaries & Strings",
    language: "python",
    tags: ["Hash Map", "Strings", "Data Processing"],
    description: `Implement a function \`count_word_frequencies(text)\` that takes a string of text, cleans it by converting to lowercase and stripping punctuation, and returns a dictionary mapping each unique word to its frequency count.`,
    examples: [
      {
        input: 'count_word_frequencies("The quick brown fox jumps over the lazy dog")',
        output: "{'the': 2, 'quick': 1, 'brown': 1, 'fox': 1, 'jumps': 1, 'over': 1, 'lazy': 1, 'dog': 1}",
        explanation: "'the' appears twice (case-insensitive), all other words appear once.",
      },
    ],
    constraints: [
      "Text length between 1 and 10,000 characters",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "Normalize the text by calling '.lower()' before splitting words.",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "Split words using text.split(). Loop over words and increment counts in a dictionary: counts[w] = counts.get(w, 0) + 1.",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "Handle multiple consecutive spaces gracefully with default .split() which handles whitespace automatically.",
      },
    ],
    starter_code: `def count_word_frequencies(text):
    counts = {}
    words = text.lower().split()
    for w in words:
        # Strip common punctuation
        clean_w = w.strip(".,!?;:")
        if clean_w:
            counts[clean_w] = counts.get(clean_w, 0) + 1
    return counts

# Test:
print(count_word_frequencies("apple banana apple orange apple"))
`,
    test_cases: [
      {
        name: "Repeated Words",
        invocation: 'count_word_frequencies("apple banana apple orange apple")',
        expected: "{'apple': 3, 'banana': 1, 'orange': 1}",
      },
      {
        name: "Case Sensitivity",
        invocation: 'count_word_frequencies("Code code CODE")',
        expected: "{'code': 3}",
      },
    ],
  },
  {
    id: "palindrome-checker",
    title: "5. Valid Palindrome Checker",
    difficulty: "Easy",
    category: "Strings & Two Pointers",
    language: "python",
    tags: ["Strings", "Two Pointers", "Clean Code"],
    description: `A phrase is a **palindrome** if, after converting all uppercase letters into lowercase letters and removing all non-alphanumeric characters, it reads the same forward and backward.

Write a function \`is_palindrome(s)\` that returns \`True\` if it is a palindrome, or \`False\` otherwise.`,
    examples: [
      {
        input: 'is_palindrome("A man, a plan, a canal: Panama")',
        output: "True",
        explanation: 'After cleaning: "amanaplanacanalpanama" is a palindrome.',
      },
      {
        input: 'is_palindrome("race a car")',
        output: "False",
        explanation: '"raceacar" is not a palindrome.',
      },
    ],
    constraints: [
      "1 <= len(s) <= 2 * 10^5",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "Filter characters using char.isalnum() to only keep letters and digits, and convert with char.lower().",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "Clean string: cleaned = ''.join(c.lower() for c in s if c.isalnum()). Then check if cleaned == cleaned[::-1].",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "An empty string or single alphanumeric character is always a valid palindrome (True).",
      },
    ],
    starter_code: `def is_palindrome(s):
    cleaned = "".join(c.lower() for c in s if c.isalnum())
    return cleaned == cleaned[::-1]

# Test:
print(is_palindrome("A man, a plan, a canal: Panama"))
`,
    test_cases: [
      {
        name: "Classic Panama",
        invocation: 'is_palindrome("A man, a plan, a canal: Panama")',
        expected: "True",
      },
      {
        name: "Not a Palindrome",
        invocation: 'is_palindrome("race a car")',
        expected: "False",
      },
      {
        name: "Whitespace & Symbols",
        invocation: 'is_palindrome(" ")',
        expected: "True",
      },
      {
        name: "With Numbers",
        invocation: 'is_palindrome("0P")',
        expected: "False",
      },
    ],
  },
  {
    id: "bank-account-oop",
    title: "6. Stateful Bank Account Class",
    difficulty: "Hard",
    category: "Object-Oriented Programming",
    language: "python",
    tags: ["Classes", "State", "Encapsulation"],
    description: `Implement a \`BankAccount\` class with the following methods:
1. \`__init__(self, owner, initial_balance=0)\`: Sets owner and starting balance.
2. \`deposit(self, amount)\`: Adds positive amount and returns the new balance. If amount <= 0, returns \`-1\`.
3. \`withdraw(self, amount)\`: Deducts amount if balance >= amount and returns the new balance. If insufficient funds or amount <= 0, returns \`-1\`.
4. \`get_balance(self)\`: Returns current balance.`,
    examples: [
      {
        input: "acc = BankAccount('Alice', 100); acc.deposit(50); acc.withdraw(30)",
        output: "120",
        explanation: "100 + 50 = 150. 150 - 30 = 120 balance.",
      },
    ],
    constraints: [
      "Balances and transaction amounts are non-negative numeric floats/ints.",
    ],
    clues: [
      {
        level: "Clue 1 (Concept)",
        text: "Store the owner and balance as instance variables (self.owner, self.balance).",
      },
      {
        level: "Clue 2 (Step-by-Step)",
        text: "In withdraw(), check if amount > 0 and self.balance >= amount before mutating self.balance.",
      },
      {
        level: "Clue 3 (Edge Case)",
        text: "Return -1 explicitly if amount <= 0 or if withdrawal exceeds current funds.",
      },
    ],
    starter_code: `class BankAccount:
    def __init__(self, owner, initial_balance=0):
        self.owner = owner
        self.balance = initial_balance

    def deposit(self, amount):
        if amount <= 0:
            return -1
        self.balance += amount
        return self.balance

    def withdraw(self, amount):
        if amount <= 0 or self.balance < amount:
            return -1
        self.balance -= amount
        return self.balance

    def get_balance(self):
        return self.balance

# Test:
acc = BankAccount("Alice", 100)
acc.deposit(50)
print(acc.withdraw(30))
`,
    test_cases: [
      {
        name: "Deposit & Withdraw Sequence",
        invocation: `(lambda: (
    acc := BankAccount("Bob", 200),
    acc.deposit(100),
    acc.withdraw(50),
    acc.get_balance()
)[-1])()`,
        expected: "250",
      },
      {
        name: "Overdraft Rejection",
        invocation: `(lambda: (
    acc := BankAccount("Charlie", 50),
    acc.withdraw(100)
))()`,
        expected: "-1",
      },
      {
        name: "Negative Deposit Rejection",
        invocation: `(lambda: (
    acc := BankAccount("Diana", 100),
    acc.deposit(-20)
))()`,
        expected: "-1",
      },
    ],
  },
];
