/**
 * Comprehensive Course & Topic Catalog for EduBridge AI
 * Provides verified syllabus, interactive concepts, runnable starter code,
 * YouTube video explanations, and practice quiz questions for all tracks.
 */

export const TOPIC_CATALOG = {
  // ─── PYTHON TRACK ─────────────────────────────────────────────────────────────
  "python-basics": {
    topic: {
      id: "python-basics",
      title: "Python Basics",
      module: "Foundations",
      subject: "Python",
      description: "Syntax, print statements, data types, and running your first Python programs.",
      youtube_url: "https://www.youtube.com/embed/rfscVS0vtbw",
      level: "Beginner",
      hours: "6h",
      color: "#2DD4E8",
    },
    concepts: [
      {
        id: "py-b-1",
        title: "Hello World & Print Statements",
        description: "Learn how the print() function outputs strings, numbers, and formatted messages to the console.",
        starter_code: `# Your first Python program\nprint("Welcome to EduBridge AI!")\n\n# Try printing formatted information\nlanguage = "Python 3"\nprint(f"Mastering {language} from foundations to advanced.")\n`,
      },
      {
        id: "py-b-2",
        title: "Primitive Data Types & Type Casting",
        description: "Understand integers, floats, strings, booleans, and how to convert between them with int(), str(), and float().",
        starter_code: `# Type inspection and casting\nage = 21\nheight = 5.9\nis_student = True\n\nprint("Type of age:", type(age))\nprint("Type of height:", type(height))\nprint("Type of is_student:", type(is_student))\n\n# Convert string to integer\nscore_str = "95"\nscore_num = int(score_str)\nprint("Score + 5 =", score_num + 5)\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 100, practice_accuracy_pct: 95, mastery_status: "mastered" },
    gaps: [],
  },

  "python-variables": {
    topic: {
      id: "python-variables",
      title: "Variables & Memory Model",
      module: "Foundations",
      subject: "Python",
      description: "Variable assignment, naming conventions, reference memory model, and string manipulation.",
      youtube_url: "https://www.youtube.com/embed/cQT33yu9VGs",
      level: "Beginner",
      hours: "5h",
      color: "#2DD4E8",
    },
    concepts: [
      {
        id: "py-v-1",
        title: "Variable Naming & Assignment",
        description: "Python dynamic typing, multiple assignments, snake_case convention, and variable re-assignment.",
        starter_code: `# Variable assignment and formatting\nuser_name = "Alex"\nx, y, z = 10, 20, 30\n\nprint(f"User: {user_name}")\nprint(f"Coordinates: ({x}, {y}, {z})")\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 100, practice_accuracy_pct: 90, mastery_status: "mastered" },
    gaps: [],
  },

  "python-conditions": {
    topic: {
      id: "python-conditions",
      title: "Conditions & Logical Branching",
      module: "Foundations",
      subject: "Python",
      description: "Boolean logic, if/elif/else statements, nested conditions, and ternary operators.",
      youtube_url: "https://www.youtube.com/embed/DZwmGgWAGRY",
      level: "Beginner",
      hours: "6h",
      color: "#2DD4E8",
    },
    concepts: [
      {
        id: "py-c-1",
        title: "If / Elif / Else Branching",
        description: "Direct control flow using conditional evaluation and comparison operators.",
        starter_code: `# Grade calculator logic\nscore = 88\n\nif score >= 90:\n    grade = "A+"\nelif score >= 80:\n    grade = "A"\nelif score >= 70:\n    grade = "B"\nelse:\n    grade = "C"\n\nprint(f"Score: {score} -> Grade: {grade}")\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 90, practice_accuracy_pct: 88, mastery_status: "mastered" },
    gaps: [],
  },

  "python-lists-loops": {
    topic: {
      id: "python-lists-loops",
      title: "Loops & List Iteration",
      module: "Foundations",
      subject: "Python",
      description: "For loops, while loops, range(), list comprehensions, break, and continue.",
      youtube_url: "https://www.youtube.com/embed/6iF8Xb7Z3dw",
      level: "Beginner",
      hours: "8h",
      color: "#2DD4E8",
    },
    concepts: [
      {
        id: "py-l-1",
        title: "For & While Loops",
        description: "Iterating through sequences, indices, and accumulator patterns.",
        starter_code: `# Iterating over lists\nnumbers = [2, 4, 6, 8, 10]\ntotal = 0\n\nfor n in numbers:\n    total += n\n    print(f"Adding {n}, current total: {total}")\n\nprint(f"Final Sum: {total}")\n`,
      },
      {
        id: "py-l-2",
        title: "List Comprehensions",
        description: "Concise syntax to transform and filter lists.",
        starter_code: `# List comprehensions\nsquares = [x**2 for x in range(1, 6)]\neven_squares = [x**2 for x in range(1, 11) if x % 2 == 0]\n\nprint("Squares:", squares)\nprint("Even Squares:", even_squares)\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 85, practice_accuracy_pct: 82, mastery_status: "developing" },
    gaps: [],
  },

  "python-functions": {
    topic: {
      id: "python-functions",
      title: "Functions & Scope",
      module: "Core Programming",
      subject: "Python",
      description: "Defining reusable blocks of logic, parameters, default values, return statements, and variable scope.",
      youtube_url: "https://www.youtube.com/embed/9Os0o3wzS_I",
      level: "Intermediate",
      hours: "10h",
      color: "#8B6BFF",
    },
    concepts: [
      {
        id: "py-f-1",
        title: "Function Definition & Calling",
        description: "The def keyword, function names, docstrings, and invocation.",
        starter_code: `# Define a greeting function\ndef greet_user(name, role="Developer"):\n    """Return a personalized greeting message."""\n    return f"Hello {name}, welcome to EduBridge as a {role}!"\n\nmsg = greet_user("Asha", "Senior AI Engineer")\nprint(msg)\n`,
      },
      {
        id: "py-f-2",
        title: "Parameters & Arguments",
        description: "Positional arguments, keyword arguments, *args, and **kwargs.",
        starter_code: `# Multiple arguments calculator\ndef calculate_statistics(*values):\n    if not values:\n        return 0, 0\n    total = sum(values)\n    avg = total / len(values)\n    return total, avg\n\ns, a = calculate_statistics(10, 20, 30, 40, 50)\nprint(f"Total: {s}, Average: {a}")\n`,
      },
      {
        id: "py-f-3",
        title: "Return Statement vs Print",
        description: "Using return to output values to calling code vs writing side-effect text to stdout.",
        starter_code: `# Return value computation\ndef compute_discount(price, discount_pct):\n    savings = price * (discount_pct / 100)\n    final_price = price - savings\n    return final_price\n\nitem_cost = compute_discount(120.0, 15)\nprint(f"Final cost after discount: " + str(item_cost))\n`,
      },
      {
        id: "py-f-4",
        title: "Variable Scope & Closures",
        description: "Local vs Global scope, LEGB rule, and stateful function closures.",
        starter_code: `# Scope demonstration\nbase_multiplier = 10\n\ndef multiplier(x):\n    local_val = x * base_multiplier\n    return local_val\n\nprint("Multiplied (5):", multiplier(5))\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 78, practice_accuracy_pct: 78, mastery_status: "developing" },
    gaps: [
      {
        id: "gap-scope-1",
        concept_id: "py-f-4",
        evidence_summary: "Tendency to mix local and global scope variables in complex functions.",
        recommended_actions: JSON.stringify([
          "Practice isolating state inside function arguments rather than global variables.",
          "Solve 3 practice exercises on explicit return values.",
        ]),
      },
    ],
  },

  "python-dicts-oop": {
    topic: {
      id: "python-dicts-oop",
      title: "Object-Oriented Programming (OOP)",
      module: "Core Programming",
      subject: "Python",
      description: "Classes, objects, __init__, self, inheritance, encapsulation, and magic methods.",
      youtube_url: "https://www.youtube.com/embed/JeznW_7DlB0",
      level: "Intermediate",
      hours: "12h",
      color: "#8B6BFF",
    },
    concepts: [
      {
        id: "py-o-1",
        title: "Classes, Objects & Attributes",
        description: "Constructing classes and instantiating objects with state and methods.",
        starter_code: `class Student:\n    def __init__(self, name, track, score):\n        self.name = name\n        self.track = track\n        self.score = score\n\n    def is_passing(self):\n        return self.score >= 70\n\n    def get_summary(self):\n        status = "PASSED" if self.is_passing() else "DEVELOPING"\n        return f"Student: {self.name} | Track: {self.track} | Status: {status}"\n\ns1 = Student("Asha", "Python AI", 92)\nprint(s1.get_summary())\n`,
      },
      {
        id: "py-o-2",
        title: "Inheritance & Polymorphism",
        description: "Extending base classes and overriding methods for clean modular code.",
        starter_code: `class Employee:\n    def __init__(self, name, salary):\n        self.name = name\n        self.salary = salary\n\n    def get_role_description(self):\n        return f"{self.name} earns " + str(self.salary) + "/yr"\n\nclass Engineer(Employee):\n    def __init__(self, name, salary, tech_stack):\n        super().__init__(name, salary)\n        self.tech_stack = tech_stack\n\n    def get_role_description(self):\n        return f"{self.name} is an Engineer specializing in {self.tech_stack}"\n\neng = Engineer("Dev", 120000, "Python & PyTorch")\nprint(eng.get_role_description())\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 20, practice_accuracy_pct: 60, mastery_status: "not_started" },
    gaps: [],
  },

  "python-apis": {
    topic: {
      id: "python-apis",
      title: "APIs & Web Integration",
      module: "Applied Python",
      subject: "Python",
      description: "Consuming RESTful APIs with requests, parsing JSON, status codes, and building endpoints with FastAPI.",
      youtube_url: "https://www.youtube.com/embed/tb8gHVqiTYs",
      level: "Intermediate",
      hours: "10h",
      color: "#38BDF8",
    },
    concepts: [
      {
        id: "py-api-1",
        title: "JSON Parsing & HTTP Requests",
        description: "Making GET/POST requests and transforming JSON payloads into Python dictionaries.",
        starter_code: `import json\n\n# Simulated API JSON Response\napi_payload = '''\n{\n  "status": "success",\n  "data": {\n    "course": "Python APIs",\n    "instructor": "EduBridge AI",\n    "rating": 4.9,\n    "modules": ["HTTP", "REST", "Authentication", "FastAPI"]\n  }\n}\n'''\n\ndata = json.loads(api_payload)\nprint("Course Name:", data["data"]["course"])\nprint("Rating:", data["data"]["rating"])\nprint("Modules count:", len(data["data"]["modules"]))\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "python-projects": {
    topic: {
      id: "python-projects",
      title: "Capstone Projects & Automation",
      module: "Applied Python",
      subject: "Python",
      description: "Real-world capstone projects, automated scripting, CLI utilities, and testing.",
      youtube_url: "https://www.youtube.com/embed/DLn3jOsTgVE",
      level: "Advanced",
      hours: "15h",
      color: "#38BDF8",
    },
    concepts: [
      {
        id: "py-proj-1",
        title: "CLI Data Pipeline Utility",
        description: "Building an automated CLI tool that cleans data and computes analytics.",
        starter_code: `# Outlier detection & summary reporter\nraw_data = [12, 14, 15, 12, 105, 16, 14, 18, 99, 13]\n\n# Filter outliers (values > 50)\nclean_data = [x for x in raw_data if x <= 50]\navg = sum(clean_data) / len(clean_data)\n\nprint("Raw Data:", raw_data)\nprint("Cleaned Data:", clean_data)\nprint(f"Mean (excluding outliers): {avg:.2f}")\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  // ─── C & C++ PROGRAMMING ──────────────────────────────────────────────────────
  "c-programming": {
    topic: {
      id: "c-programming",
      title: "C Programming",
      module: "Systems Programming",
      subject: "C",
      description: "Master low-level systems programming, memory management, pointers, and performance-critical computing.",
      youtube_url: "https://www.youtube.com/embed/KJgsSFOSQv0",
      level: "Beginner → Intermediate",
      hours: "48h",
      color: "#60A5FA",
    },
    concepts: [
      {
        id: "c-1",
        title: "C Syntax, Compilation & Data Types",
        description: "GCC compilation model, main() return codes, printf(), scanf(), and primitive type sizes.",
        starter_code: `#include <stdio.h>\n\nint main() {\n    printf("Mastering C Systems Programming with EduBridge!\\n");\n    int a = 42;\n    float pi = 3.14159f;\n    printf("Integer: %d, Float: %.2f\\n", a, pi);\n    return 0;\n}\n`,
      },
      {
        id: "c-2",
        title: "Pointers & Dynamic Memory Allocation",
        description: "Addresses (&), dereferencing (*), pointer arithmetic, malloc(), calloc(), realloc(), and free().",
        starter_code: `#include <stdio.h>\n#include <stdlib.h>\n\nint main() {\n    int num = 100;\n    int *ptr = &num;\n    printf("Value: %d, Address: %p, Dereferenced: %d\\n", num, (void*)ptr, *ptr);\n    \n    // Dynamic allocation\n    int *arr = (int*)malloc(3 * sizeof(int));\n    if (arr != NULL) {\n        arr[0] = 10; arr[1] = 20; arr[2] = 30;\n        printf("Dynamic Array[1]: %d\\n", arr[1]);\n        free(arr);\n    }\n    return 0;\n}\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "cpp-programming": {
    topic: {
      id: "cpp-programming",
      title: "C++ Programming",
      module: "Systems & High Performance",
      subject: "C++",
      description: "Modern C++ (C++17/20), STL containers, OOP, Smart Pointers (unique_ptr, shared_ptr), and Templates.",
      youtube_url: "https://www.youtube.com/embed/vLnPwxZdW4Y",
      level: "Beginner → Intermediate",
      hours: "60h",
      color: "#818CF8",
    },
    concepts: [
      {
        id: "cpp-1",
        title: "Modern C++ & STL Mastery",
        description: "std::vector, std::unordered_map, iterators, lambdas, and auto keyword.",
        starter_code: `#include <iostream>\n#include <vector>\n#include <algorithm>\n\nint main() {\n    std::vector<int> nums = {5, 2, 8, 1, 9};\n    std::sort(nums.begin(), nums.end());\n    \n    std::cout << "Sorted STL Vector: ";\n    for (int n : nums) {\n        std::cout << n << " ";\n    }\n    std::cout << std::endl;\n    return 0;\n}\n`,
      },
      {
        id: "cpp-2",
        title: "Smart Pointers & RAII",
        description: "std::unique_ptr, std::shared_ptr, and automatic memory lifecycle management without memory leaks.",
        starter_code: `#include <iostream>\n#include <memory>\n\nclass Resource {\npublic:\n    Resource() { std::cout << "Resource Acquired\\n"; }\n    ~Resource() { std::cout << "Resource Destroyed\\n"; }\n    void sayHello() { std::cout << "Hello from Smart Pointer!\\n"; }\n};\n\nint main() {\n    std::unique_ptr<Resource> res = std::make_unique<Resource>();\n    res->sayHello();\n    return 0;\n}\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  // ─── JAVA PROGRAMMING ─────────────────────────────────────────────────────────
  "java-programming": {
    topic: {
      id: "java-programming",
      title: "Java Programming",
      module: "Enterprise Architecture",
      subject: "Java",
      description: "Enterprise Java, JVM Architecture, OOP Design Patterns, Collections Framework, and Multithreading.",
      youtube_url: "https://www.youtube.com/embed/BGTx91t8q50",
      level: "Beginner → Intermediate",
      hours: "65h",
      color: "#F97316",
    },
    concepts: [
      {
        id: "java-1",
        title: "Java OOP & Collections Framework",
        description: "Classes, interfaces, ArrayList, HashMap, Stream API, and exception handling.",
        starter_code: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<String> tracks = new ArrayList<>(Arrays.asList("Java", "Spring Boot", "Microservices"));\n        System.out.println("EduBridge Java Track: " + tracks);\n        \n        Map<String, Integer> scores = new HashMap<>();\n        scores.put("Java Core", 95);\n        scores.put("OOP", 90);\n        System.out.println("Diagnostic Scores: " + scores);\n    }\n}\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  // ─── JAVASCRIPT & WEB DEV ────────────────────────────────────────────────────
  "javascript": {
    topic: {
      id: "javascript",
      title: "JavaScript",
      module: "Web Engineering",
      subject: "JavaScript",
      description: "Modern ECMAScript (ES6+), Async Event Loop, Closures, DOM Manipulation, Fetch API, and Promises.",
      youtube_url: "https://www.youtube.com/embed/hdI2bqOjy3c",
      level: "Beginner → Intermediate",
      hours: "55h",
      color: "#FBBF24",
    },
    concepts: [
      {
        id: "js-1",
        title: "Modern JS (ES6+), Async/Await & Event Loop",
        description: "Arrow functions, destructuring, spread/rest, Promises, async/await, and microtask queues.",
        starter_code: `// Async JavaScript with Fetch and Promises\nasync function fetchCurriculum() {\n  const modules = ["ES6+", "Async/Await", "DOM", "Event Loop"];\n  console.log("Loading EduBridge JS Modules...");\n  \n  return new Promise((resolve) => {\n    setTimeout(() => resolve(modules), 500);\n  });\n}\n\nfetchCurriculum().then((res) => {\n  console.log("Loaded Modules:", res.join(" -> "));\n});\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "html-css": {
    topic: {
      id: "html-css",
      title: "HTML / CSS & Responsive Design",
      module: "Web Engineering",
      subject: "HTML/CSS",
      description: "Semantic HTML5, CSS3, Flexbox, CSS Grid, Responsive Design, CSS Variables, and a11y.",
      youtube_url: "https://www.youtube.com/embed/mU6anWqZJcc",
      level: "Beginner",
      hours: "40h",
      color: "#34D399",
    },
    concepts: [
      {
        id: "html-1",
        title: "Semantic HTML5 & Modern CSS Layouts",
        description: "Clean semantic markup with header, main, nav, section, CSS Flexbox and Grid.",
        starter_code: `/* CSS Grid and Flexbox Layout snippet */\n.container {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));\n  gap: 1.5rem;\n  padding: 2rem;\n  background: #080B14;\n  color: #F8FAFC;\n}\n\n.card {\n  display: flex;\n  flex-direction: column;\n  border-radius: 1rem;\n  border: 1px solid #1E293B;\n  background: #121829;\n  padding: 1.25rem;\n}\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  // ─── COMPUTER SCIENCE ────────────────────────────────────────────────────────
  "dsa": {
    topic: {
      id: "dsa",
      title: "Data Structures & Algorithms",
      module: "Computer Science",
      subject: "DSA",
      description: "Arrays, Linked Lists, Trees, Graphs, Dynamic Programming, Greedy Algorithms, and Asymptotic Big-O.",
      youtube_url: "https://www.youtube.com/embed/videoseries?list=PLgUwDviBIf0oF6QL8m22w1hIDC1vJ_BHz",
      level: "Intermediate → Advanced",
      hours: "100h",
      color: "#8B6BFF",
    },
    concepts: [
      {
        id: "dsa-1",
        title: "Arrays, Two Pointers & Sliding Window",
        description: "Optimizing array problems from O(N^2) to O(N) using two pointer and window techniques.",
        starter_code: `# Two Sum with Hash Map - O(N) Time, O(N) Space\ndef two_sum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        complement = target - num\n        if complement in seen:\n            return [seen[complement], i]\n        seen[num] = i\n    return []\n\nindices = two_sum([2, 7, 11, 15], 9)\nprint("Indices:", indices) # [0, 1]\n`,
      },
      {
        id: "dsa-2",
        title: "Binary Trees & Graph Traversals (BFS / DFS)",
        description: "Tree traversals (inorder, preorder, postorder) and Breadth-First & Depth-First search algorithms.",
        starter_code: `from collections import deque\n\n# BFS Graph Traversal\ndef bfs(graph, start):\n    visited = set([start])\n    queue = deque([start])\n    order = []\n    \n    while queue:\n        node = queue.popleft()\n        order.append(node)\n        for neighbor in graph.get(node, []):\n            if neighbor not in visited:\n                visited.add(neighbor)\n                queue.append(neighbor)\n    return order\n\ng = {"A": ["B", "C"], "B": ["D"], "C": ["E"], "D": [], "E": []}\nprint("BFS Order:", bfs(g, "A"))\n`,
      },
    ],
    mastery: { content_completed: 1, practiced_pct: 45, practice_accuracy_pct: 85, mastery_status: "developing" },
    gaps: [],
  },

  "sql": {
    topic: {
      id: "sql",
      title: "SQL & Relational Databases",
      module: "Computer Science",
      subject: "SQL",
      description: "Relational Queries, Complex JOINs, Aggregations, Window Functions, CTEs, Subqueries, and Indexing.",
      youtube_url: "https://www.youtube.com/embed/HXV3zeQKqGY",
      level: "Beginner → Intermediate",
      hours: "45h",
      color: "#06B6D4",
    },
    concepts: [
      {
        id: "sql-1",
        title: "Complex JOINs, Aggregations & CTEs",
        description: "Writing Common Table Expressions (WITH), Window Functions (ROW_NUMBER, RANK), and Multi-table JOINs.",
        starter_code: `-- High-performing CTE with Window Function\nWITH RankedStudentScores AS (\n  SELECT \n    student_id,\n    topic_id,\n    score,\n    ROW_NUMBER() OVER (PARTITION BY topic_id ORDER BY score DESC) as rank_in_topic\n  FROM practice_attempts\n)\nSELECT student_id, topic_id, score\nFROM RankedStudentScores\nWHERE rank_in_topic = 1;\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "dbms": {
    topic: {
      id: "dbms",
      title: "Database Management Systems (DBMS)",
      module: "Computer Science",
      subject: "DBMS",
      description: "Relational Theory, ACID Transactions, Concurrency Control (2PL, MVCC), Normalization, and WAL Logging.",
      youtube_url: "https://www.youtube.com/embed/videoseries?list=PLxCzCOWd7aiFAN6I8C9azFc4AxKsHRept",
      level: "Intermediate",
      hours: "40h",
      color: "#A78BFA",
    },
    concepts: [
      {
        id: "dbms-1",
        title: "ACID Properties & Transaction Isolation",
        description: "Atomicity, Consistency, Isolation, Durability, Dirty Reads, Phantom Reads, and 2-Phase Locking.",
        starter_code: `# Conceptual Transaction Simulation in Python\nclass BankDatabase:\n    def __init__(self):\n        self.accounts = {"Alice": 1000, "Bob": 500}\n        \n    def transfer(self, sender, receiver, amount):\n        # Atomicity check\n        if self.accounts.get(sender, 0) < amount:\n            print("Transaction ABORTED: Insufficient funds.")\n            return False\n        \n        self.accounts[sender] -= amount\n        self.accounts[receiver] += amount\n        print("Transaction COMMITTED: " + str(amount) + " from " + sender + " to " + receiver)\n        return True\n\ndb = BankDatabase()\ndb.transfer("Alice", "Bob", 200)\nprint("Final Balances:", db.accounts)\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "operating-systems": {
    topic: {
      id: "operating-systems",
      title: "Operating Systems",
      module: "Computer Science",
      subject: "OS",
      description: "Processes, Threads, CPU Scheduling, Virtual Memory, Paging, Page Replacement, Semaphores, and Deadlocks.",
      youtube_url: "https://www.youtube.com/embed/videoseries?list=PLxCzCOWd7aiGz9donHRrE9I3Mwn6XdP8p",
      level: "Intermediate",
      hours: "50h",
      color: "#F472B6",
    },
    concepts: [
      {
        id: "os-1",
        title: "Process Scheduling & Concurrency",
        description: "Round Robin, Shortest Job First, Race Conditions, Semaphores, and Mutex locks.",
        starter_code: `import threading\nimport time\n\ncounter = 0\nlock = threading.Lock()\n\ndef increment():\n    global counter\n    for _ in range(10000):\n        with lock:\n            counter += 1\n\nt1 = threading.Thread(target=increment)\nt2 = threading.Thread(target=increment)\nt1.start(); t2.start()\nt1.join(); t2.join()\n\nprint("Thread-Safe Counter Result:", counter)\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "react": {
    topic: {
      id: "react",
      title: "React & Modern Frontend",
      module: "Web Engineering",
      subject: "React",
      description: "Components, JSX, Hooks (useState, useEffect, useMemo), Context API, React Router, and Performance.",
      youtube_url: "https://www.youtube.com/embed/bMknfKXIFA8",
      level: "Intermediate",
      hours: "50h",
      color: "#38BDF8",
    },
    concepts: [
      {
        id: "react-1",
        title: "React Hooks, State & Component Tree",
        description: "Master state management with useState, lifecycle effects with useEffect, and custom hooks.",
        starter_code: `// React Functional Component\nimport React, { useState, useEffect } from 'react';\n\nexport function Counter() {\n  const [count, setCount] = useState(0);\n  \n  useEffect(() => {\n    document.title = "Count: " + count;\n  }, [count]);\n  \n  return (\n    <div className="p-4 rounded-xl bg-slate-900 text-white">\n      <p>Current Count: {count}</p>\n      <button onClick={() => setCount(c => c + 1)} className="px-3 py-1 bg-violet-600 rounded-lg">\n        Increment\n      </button>\n    </div>\n  );\n}\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "nodejs": {
    topic: {
      id: "nodejs",
      title: "Node.js & Backend Architecture",
      module: "Web Engineering",
      subject: "Node.js",
      description: "Event-driven runtime, Express.js, REST APIs, JWT Authentication, Middleware, and Database drivers.",
      youtube_url: "https://www.youtube.com/embed/Oe421EPjeBE",
      level: "Intermediate",
      hours: "45h",
      color: "#22C55E",
    },
    concepts: [
      {
        id: "node-1",
        title: "Express Middleware & REST Routes",
        description: "Building production REST APIs with routing, error-handling middleware, and JWT validation.",
        starter_code: `// Express.js REST server endpoint structure\nimport express from 'express';\n\nconst app = express();\napp.use(express.json());\n\napp.get('/api/health', (req, res) => {\n  res.json({ status: 'healthy', timestamp: new Date().toISOString() });\n});\n\nconsole.log("Express route handler configured.");\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },

  "machine-learning": {
    topic: {
      id: "machine-learning",
      title: "Machine Learning Foundations",
      module: "AI & Data Science",
      subject: "Machine Learning",
      description: "Supervised Learning, Regressions, Decision Trees, Random Forests, Scikit-Learn, and Model Evaluation.",
      youtube_url: "https://www.youtube.com/embed/i_LwzRVP7bg",
      level: "Intermediate → Advanced",
      hours: "80h",
      color: "#EC4899",
    },
    concepts: [
      {
        id: "ml-1",
        title: "Model Training, Loss Functions & Evaluation",
        description: "Feature engineering, train/test split, Mean Squared Error, Confusion Matrix, Precision, Recall, and ROC-AUC.",
        starter_code: `# Linear Regression Concept with Pure Python\nx = [1, 2, 3, 4, 5]\ny = [2, 4, 6, 8, 10]\n\n# Calculate slope (m) and intercept (c)\nx_mean = sum(x) / len(x)\ny_mean = sum(y) / len(y)\n\nnumerator = sum((xi - x_mean) * (yi - y_mean) for xi, yi in zip(x, y))\ndenominator = sum((xi - x_mean)**2 for xi in x)\nm = numerator / denominator\nc = y_mean - m * x_mean\n\nprint(f"Fitted Model: y = {m:.2f}x + {c:.2f}")\n`,
      },
    ],
    mastery: { content_completed: 0, practiced_pct: 0, practice_accuracy_pct: 0, mastery_status: "not_started" },
    gaps: [],
  },
};

// Aliases mapping so any course slug or topic name resolves smoothly
export const TOPIC_ALIASES = {
  // Programming
  "c": "c-programming",
  "c-programming": "c-programming",
  "cpp": "cpp-programming",
  "cpp-programming": "cpp-programming",
  "java": "java-programming",
  "java-programming": "java-programming",
  "python": "python-basics",
  "python-programming": "python-functions",
  "javascript": "javascript",
  "html-css": "html-css",
  
  // CS Core
  "dsa": "dsa",
  "sql": "sql",
  "dbms": "dbms",
  "operating-systems": "operating-systems",
  "os": "operating-systems",
  "computer-networks": "operating-systems",
  "system-design": "dsa",

  // Web Dev
  "react": "react",
  "frontend-dev": "react",
  "nodejs": "nodejs",
  "backend-dev": "nodejs",
  "fullstack": "react",

  // AI & Data
  "machine-learning": "machine-learning",
  "ml": "machine-learning",
  "deep-learning": "machine-learning",
  "data-analytics": "sql",
  "generative-ai": "machine-learning",
  "docker-kubernetes": "nodejs",
  "cybersecurity": "c-programming",
  "git-github": "python-basics",
};

export function getTopicData(topicId) {
  if (!topicId) return TOPIC_CATALOG["python-functions"];

  const cleanId = String(topicId).toLowerCase().trim();
  
  // Direct match
  if (TOPIC_CATALOG[cleanId]) {
    return TOPIC_CATALOG[cleanId];
  }

  // Alias match
  const alias = TOPIC_ALIASES[cleanId];
  if (alias && TOPIC_CATALOG[alias]) {
    return TOPIC_CATALOG[alias];
  }

  // Substring match
  const foundKey = Object.keys(TOPIC_CATALOG).find(
    (k) => cleanId.includes(k) || k.includes(cleanId)
  );
  if (foundKey) {
    return TOPIC_CATALOG[foundKey];
  }

  // Default fallback
  return TOPIC_CATALOG["python-functions"];
}
