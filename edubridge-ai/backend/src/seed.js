import "dotenv/config";
import { nanoid } from "nanoid";
import bcrypt from "bcryptjs";
import db from "./db.js";
import { analyzeConcept } from "./services/gapDetection.js";

console.log("Seeding EduBridge AI database...");

db.exec(`
DELETE FROM teacher_students; DELETE FROM roadmap_nodes; DELETE FROM ai_conversations;
DELETE FROM learning_gaps; DELETE FROM mastery; DELETE FROM practice_attempts;
DELETE FROM practice_questions; DELETE FROM source_chunks; DELETE FROM source_documents;
DELETE FROM concepts; DELETE FROM topics; DELETE FROM users;
`);

// ---------- Topics (Python Developer track) ----------
const topicDefs = [
  { title: "Python Basics", module: "Foundations", desc: "Syntax, print statements, and running your first programs.", youtubeUrl: "https://www.youtube.com/embed/rfscVS0vtbw" },
  { title: "Variables", module: "Foundations", desc: "Storing and naming data.", youtubeUrl: "https://www.youtube.com/embed/cQT33yu9VGs" },
  { title: "Conditions", module: "Foundations", desc: "Branching logic with if/elif/else.", youtubeUrl: "https://www.youtube.com/embed/DZwmGgWAGRY" },
  { title: "Loops", module: "Foundations", desc: "Repetition with for and while.", youtubeUrl: "https://www.youtube.com/embed/6iF8Xb7Z3dw" },
  { title: "Functions", module: "Core Programming", desc: "Defining reusable blocks of logic, parameters, and return values.", youtubeUrl: "https://www.youtube.com/embed/9Os0o3wzS_I" },
  { title: "OOP", module: "Core Programming", desc: "Classes, objects, and encapsulation.", youtubeUrl: "https://www.youtube.com/embed/JeznW_7DlB0" },
  { title: "APIs", module: "Applied Python", desc: "Consuming and building simple web APIs.", youtubeUrl: "https://www.youtube.com/embed/tb8gHVqiTYs" },
  { title: "Projects", module: "Applied Python", desc: "Real-world capstone projects.", youtubeUrl: "https://www.youtube.com/embed/DLn3jOsTgVE" },
];

const topics = {};
topicDefs.forEach((t, i) => {
  const id = nanoid();
  db.prepare(
    `INSERT INTO topics (id, subject, module, title, order_index, description, youtube_url) VALUES (?, 'Python', ?, ?, ?, ?, ?)`
  ).run(id, t.module, t.title, i, t.desc, t.youtubeUrl);
  topics[t.title] = id;
});

// ---------- Concepts for Functions (deep-dive topic for the demo) ----------
const conceptDefs = [
  { 
    topic: "Functions", 
    title: "Function Definition & Calling", 
    desc: "def keyword, function names, calling a function.",
    starterCode: `# Define a function named greet_user that prints a welcome message\ndef greet_user(username):\n    print(f"Welcome back, {username}!")\n\n# Call the function with your name below\ngreet_user("Asha")\n`
  },
  { 
    topic: "Functions", 
    title: "Parameters & Arguments", 
    desc: "Passing values into a function.",
    starterCode: `# Define a function to calculate the area of a rectangle\ndef calculate_area(width, height):\n    area = width * height\n    print(f"Width: {width}, Height: {height}, Area: {area}")\n\n# Try calling the function with different width and height arguments\ncalculate_area(10, 5)\n`
  },
  { 
    topic: "Functions", 
    title: "Return Statement", 
    desc: "Using return to send a value back to the caller, vs print().",
    starterCode: `# Difference between print() and return\ndef add_numbers(x, y):\n    # Try changing print to return and see how the result variable is affected\n    print("Inside function (printing):", x + y)\n    # return x + y\n\nresult = add_numbers(10, 20)\nprint("Outside function (result):", result)\n`
  },
  { 
    topic: "Functions", 
    title: "Variable Scope", 
    desc: "Local vs global variables inside functions.",
    starterCode: `# Global variable\nmessage = "I am global"\n\ndef my_function():\n    # Local variable\n    local_val = "I am local"\n    print("Inside function - message:", message)\n    print("Inside function - local_val:", local_val)\n\nmy_function()\n# Try accessing local_val outside the function to see what happens\n# print(local_val)\n`
  },
];
const concepts = {};
conceptDefs.forEach((c) => {
  const id = nanoid();
  db.prepare(`INSERT INTO concepts (id, topic_id, title, description, starter_code) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    topics[c.topic],
    c.title,
    c.desc,
    c.starterCode
  );
  concepts[c.title] = id;
});

// Minimal concept stubs for other topics so mastery/roadmap logic has something to reference
const stubCodes = {
  "Python Basics": `# Write your first Python program!\nprint("Hello, EduBridge!")\n`,
  "Variables": `# Create some variables and print their values\nname = "EduBridge Student"\nage = 20\nprint(f"{name} is {age} years old.")\n`,
  "Conditions": `# Check if a number is positive, negative, or zero\nnumber = 15\n\nif number > 0:\n    print("Positive")\nelif number < 0:\n    print("Negative")\nelse:\n    print("Zero")\n`,
  "Loops": `# Print numbers from 1 to 5 using a for loop\nfor i in range(1, 6):\n    print(f"Number: {i}")\n`,
  "OOP": `class Student:\n    def __init__(self, name, score):\n        self.name = name\n        self.score = score\n\n    def display(self):\n        print(f"Student: {self.name}, Score: {self.score}")\n\ns1 = Student("Asha", 95)\ns1.display()\n`,
  "APIs": `import json\nresponse = {"status": "success", "data": {"topic": "APIs", "completed": True}}\nprint(json.dumps(response, indent=2))\n`,
  "Projects": `# Create a simple guessing game project\nsecret_number = 7\nguess = 7\n\nif guess == secret_number:\n    print("Congratulations! You guessed it!")\nelse:\n    print("Try again!")\n`
};

["Python Basics", "Variables", "Conditions", "Loops", "OOP", "APIs", "Projects"].forEach((t) => {
  const id = nanoid();
  db.prepare(`INSERT INTO concepts (id, topic_id, title, description, starter_code) VALUES (?, ?, ?, ?, ?)`).run(
    id,
    topics[t],
    `${t} fundamentals`,
    `Core fundamentals of ${t}.`,
    stubCodes[t]
  );
  concepts[`${t} fundamentals`] = id;
});

// ---------- Open/public educational sources (curated, real reference works) ----------
const sourceDefs = [
  {
    title: "The Python Tutorial - Defining Functions",
    author: "Python Software Foundation (docs.python.org)",
    subject: "Python",
    topic: "Functions",
    language: "en",
    license: "PSF Documentation License",
    url: "https://docs.python.org/3/tutorial/controlflow.html#defining-functions",
    section: "4.6 Defining Functions",
  },
  {
    title: "How to Think Like a Computer Scientist - Functions",
    author: "Open Book Project / Runestone Academy (OER)",
    subject: "Python",
    topic: "Functions",
    language: "en",
    license: "Creative Commons BY-NC-SA",
    url: "https://runestone.academy/ns/books/published/thinkcspy/Functions/toctree.html",
    section: "Chapter 4: Functions",
  },
  {
    title: "Python Functions - Telugu Learner Notes (OER, community translated)",
    author: "EduBridge Open Curriculum Project",
    subject: "Python",
    topic: "Functions",
    language: "te",
    license: "Creative Commons BY-SA",
    url: "https://docs.python.org/3/tutorial/controlflow.html#defining-functions",
    section: "ఫంక్షన్లు: return మరియు print() మధ్య తేడా",
  },
];

const sourceIds = sourceDefs.map((s) => {
  const id = nanoid();
  db.prepare(
    `INSERT INTO source_documents (id, title, author_org, subject, topic_id, language, license, url, section)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, s.title, s.author, s.subject, topics[s.topic], s.language, s.license, s.url, s.section);
  return id;
});

// ---------- Source chunks (retrievable knowledge base content) ----------
const chunkDefs = [
  {
    source: 0,
    concept: "Function Definition & Calling",
    level: "beginner",
    language: "en",
    keywords: "def,function,define,call,calling",
    content:
      "A function is defined using the `def` keyword, followed by the function name and parentheses. For example: `def greet(): print(\"Hello\")`. To run the code inside the function, you must CALL it by writing its name followed by parentheses: `greet()`. Defining a function does not run it - calling it does.",
  },
  {
    source: 0,
    concept: "Parameters & Arguments",
    level: "beginner",
    language: "en",
    keywords: "parameter,argument,input,pass",
    content:
      "Parameters are variables listed inside the parentheses in the function definition, e.g. `def greet(name):`. Arguments are the actual values you pass in when calling the function, e.g. `greet(\"Asha\")` passes the argument \"Asha\" into the parameter `name`.",
  },
  {
    source: 0,
    concept: "Return Statement",
    level: "beginner",
    language: "en",
    keywords: "return,print,output,value,send back",
    content:
      "The `return` statement sends a value BACK to the code that called the function, so it can be stored or used later, e.g. `result = add(2,3)`. This is different from `print()`, which only displays text on the screen and does not give the caller anything to work with. A function without a `return` statement returns `None` by default. If you only `print()` inside a function and try to use its result elsewhere, you'll get `None` because nothing was returned.",
  },
  {
    source: 1,
    concept: "Return Statement",
    level: "beginner",
    language: "en",
    keywords: "return,print,difference,value,caller",
    content:
      "A common beginner confusion is mixing up `print()` and `return`. `print()` is for the human reading the screen. `return` is for the program itself - it hands a value back to whatever called the function so that value can be reused in further calculations. Example: `def square(x): return x * x` lets you do `y = square(4) + 1`, giving `17`. If you used `print(x*x)` instead of `return`, `y` would end up being `None`, and adding 1 to it would cause an error.",
  },
  {
    source: 1,
    concept: "Variable Scope",
    level: "beginner",
    language: "en",
    keywords: "scope,local,global,variable",
    content:
      "A variable created inside a function is local - it only exists while the function runs and cannot be accessed outside it. A variable created outside all functions is global and can be read (but not directly modified) from inside a function.",
  },
  {
    source: 2,
    concept: "Return Statement",
    level: "beginner",
    language: "te",
    keywords: "return,print,value,తేడా",
    content:
      "print() మరియు return మధ్య తేడా: print() కేవలం స్క్రీన్ మీద విలువను చూపిస్తుంది, కానీ ఆ విలువను ప్రోగ్రామ్‌లో మళ్లీ వాడలేము. return అనేది ఫంక్షన్ లెక్కించిన విలువను తిరిగి కాల్ చేసిన చోటుకి పంపిస్తుంది, తద్వారా దాన్ని వేరే వేరియబుల్‌లో నిల్వ చేసుకోవచ్చు లేదా తర్వాతి లెక్కల్లో వాడొచ్చు. ఉదాహరణ: def square(x): return x * x -- ఇక్కడ y = square(4) + 1 అంటే y విలువ 17 అవుతుంది. అదే print(x*x) వాడితే, ఫంక్షన్ ఏమీ 'return' చేయదు కాబట్టి y విలువ None అవుతుంది.",
  },
];

chunkDefs.forEach((c) => {
  db.prepare(
    `INSERT INTO source_chunks (id, source_id, concept_id, topic_id, language, level, content, keywords)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(nanoid(), sourceIds[c.source], concepts[c.concept], topics["Functions"], c.language, c.level, c.content, c.keywords);
});

// ---------- Practice questions (adaptive ladder for Return Statement concept) ----------
const returnConceptId = concepts["Return Statement"];
const functionsTopicId = topics["Functions"];

const questionDefs = [
  {
    difficulty: "easy",
    level_order: 1,
    prompt: 'What does `print("hi")` do inside a function, compared to `return "hi"`?',
    choices: [
      "print() sends the value back to the caller; return only displays it",
      "return sends the value back to the caller; print() only displays it on screen",
      "They do exactly the same thing",
      "Neither can be used inside a function",
    ],
    correct: "return sends the value back to the caller; print() only displays it on screen",
    explanation: "return hands the value back to whoever called the function so it can be reused. print() just shows text on the screen.",
  },
  {
    difficulty: "easy",
    level_order: 2,
    prompt: "def add(a, b):\n    print(a + b)\n\nresult = add(2, 3)\nprint(result)\n\nWhat gets printed on the second print?",
    choices: ["5", "None", "2 3", "Error"],
    correct: "None",
    explanation: "add() only prints inside itself and never returns anything, so `result` is None by default.",
  },
  {
    difficulty: "medium",
    level_order: 3,
    prompt: "Fix this function so `total = add(2,3)` correctly gives 5:\n\ndef add(a, b):\n    print(a + b)",
    choices: [
      "Change print(a + b) to return a + b",
      "Change print(a + b) to return(a, b)",
      "Add global total = a + b",
      "No change needed",
    ],
    correct: "Change print(a + b) to return a + b",
    explanation: "Replacing print with return lets the caller capture the computed value in a variable.",
  },
  {
    difficulty: "medium",
    level_order: 4,
    prompt: "Write a function `square(x)` that RETURNS x squared (conceptually - pick the correct definition):",
    choices: [
      "def square(x): print(x*x)",
      "def square(x): return x*x",
      "def square(x): x*x",
      "def square(x): return; x*x",
    ],
    correct: "def square(x): return x*x",
    explanation: "return x*x computes the square and sends it back to the caller in one step.",
  },
  {
    difficulty: "hard",
    level_order: 5,
    prompt: "y = square(4) + 1\n\nUsing def square(x): return x*x, what is y?",
    choices: ["16", "17", "None", "TypeError"],
    correct: "17",
    explanation: "square(4) returns 16, and 16 + 1 = 17. Because return provides a real value, arithmetic on it works.",
  },
];

questionDefs.forEach((q) => {
  db.prepare(
    `INSERT INTO practice_questions (id, topic_id, concept_id, difficulty, level_order, prompt, choices, correct_answer, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(nanoid(), functionsTopicId, returnConceptId, q.difficulty, q.level_order, q.prompt, JSON.stringify(q.choices), q.correct, q.explanation);
});

// A couple of easy questions for Function Definition & Calling too, so the topic isn't empty
const defConceptId = concepts["Function Definition & Calling"];
[
  {
    difficulty: "easy",
    level_order: 1,
    prompt: "def greet():\n    print(\"Hello\")\n\nWhich line actually makes \"Hello\" appear on screen?",
    choices: ["def greet():", "print(\"Hello\") alone, without calling greet()", "greet()", "Nothing runs automatically"],
    correct: "greet()",
    explanation: "Defining a function only creates it. You must call it with greet() to execute its code.",
  },
  {
    difficulty: "easy",
    level_order: 2,
    prompt: "What keyword starts a function definition in Python?",
    choices: ["func", "def", "function", "define"],
    correct: "def",
    explanation: "Python uses the `def` keyword to define a function.",
  },
].forEach((q) => {
  db.prepare(
    `INSERT INTO practice_questions (id, topic_id, concept_id, difficulty, level_order, prompt, choices, correct_answer, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(nanoid(), functionsTopicId, defConceptId, q.difficulty, q.level_order, q.prompt, JSON.stringify(q.choices), q.correct, q.explanation);
});

// ---------- Demo accounts ----------
const studentPassHash = bcrypt.hashSync("password123", 10);
const studentId = nanoid();
db.prepare(
  `INSERT INTO users (id, name, email, password_hash, role, preferred_language, skill_level, career_goal, xp, streak)
   VALUES (?, 'Asha Reddy', 'student@edubridge.ai', ?, 'student', 'te', 'beginner', 'Python Developer', 40, 12)`
).run(studentId, studentPassHash);

const teacherPassHash = bcrypt.hashSync("password123", 10);
const teacherId = nanoid();
db.prepare(
  `INSERT INTO users (id, name, email, password_hash, role) VALUES (?, 'Mr. Rao', 'teacher@edubridge.ai', ?, 'teacher')`
).run(teacherId, teacherPassHash);

db.prepare(`INSERT INTO teacher_students (id, teacher_id, student_id) VALUES (?, ?, ?)`).run(
  nanoid(),
  teacherId,
  studentId
);

// ---------- Roadmap for demo student ----------
Object.values(topics).forEach((topicId, i) => {
  db.prepare(
    "INSERT INTO roadmap_nodes (id, user_id, topic_id, status, order_index) VALUES (?, ?, ?, ?, ?)"
  ).run(nanoid(), studentId, topicId, i === 0 ? "completed" : i <= 3 ? "completed" : i === 4 ? "current" : "locked", i);
});

// Mark earlier topics mastered, functions in progress
["Python Basics", "Variables", "Conditions", "Loops"].forEach((t) => {
  db.prepare(
    `INSERT INTO mastery (id, user_id, topic_id, content_completed, video_progress_pct, practiced_pct, practice_accuracy_pct, mastery_status, mastery_score)
     VALUES (?, ?, ?, 1, 100, 100, 90, 'mastered', 92)`
  ).run(nanoid(), studentId, topics[t]);
});

db.prepare(
  `INSERT INTO mastery (id, user_id, topic_id, content_completed, video_progress_pct, practiced_pct, practice_accuracy_pct, mastery_status, mastery_score)
   VALUES (?, ?, ?, 1, 100, 40, 35, 'developing', 45)`
).run(nanoid(), studentId, functionsTopicId);

// ---------- Simulate the demo scenario: repeated print()/return confusion ----------
const demoAttempts = [
  { qIdx: 2, correct: false }, // medium fix -> wrong
  { qIdx: 0, correct: false }, // easy concept -> wrong
  { qIdx: 1, correct: false }, // easy trace -> wrong
  { qIdx: 3, correct: true },  // starting to improve
];

const returnQuestions = db
  .prepare("SELECT * FROM practice_questions WHERE concept_id=? ORDER BY level_order ASC")
  .all(returnConceptId);

demoAttempts.forEach((a) => {
  const q = returnQuestions[a.qIdx];
  const selected = a.correct ? q.correct_answer : "WRONG_DEMO_ANSWER";
  db.prepare(
    `INSERT INTO practice_attempts (id, user_id, question_id, topic_id, concept_id, selected_answer, is_correct, time_taken_seconds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(nanoid(), studentId, q.id, functionsTopicId, returnConceptId, selected, a.correct ? 1 : 0, 45);
});

analyzeConcept({ userId: studentId, topicId: functionsTopicId, conceptId: returnConceptId });

console.log("Seed complete.");
console.log("Demo student login: student@edubridge.ai / password123 (preferred language: Telugu)");
console.log("Demo teacher login: teacher@edubridge.ai / password123");
