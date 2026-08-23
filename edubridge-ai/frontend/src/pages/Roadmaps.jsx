import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { getYouTubeEmbedUrl } from "../utils/youtube.js";

// ─── All 4 Roadmap Categories ──────────────────────────────────────────────────
const ROADMAPS = [
  {
    id: "programming",
    title: "Programming Languages",
    icon: "💻",
    color: "#818CF8",
    gradient: "from-indigo-600/20 to-violet-600/10",
    border: "border-indigo-500/30",
    tagColor: "bg-indigo-500/10 text-indigo-300 border-indigo-500/30",
    description:
      "Master programming foundations: C, C++, Java, Python, JavaScript, and HTML/CSS with curated YouTube resources.",
    subjects: [
      {
        id: "c",
        name: "C Programming",
        icon: "⚙️",
        hours: "48h",
        level: "Beginner → Intermediate",
        description:
          "Master low-level systems programming, memory management, pointers, and performance-critical computing.",
        learningPath: [
          { step: 1, title: "C Syntax, Compilation & Data Types", level: "Beginner" },
          { step: 2, title: "Pointers & Dynamic Memory Allocation", level: "Intermediate" },
        ],
        bestCourse: {
          label: "Harvard CS50: Introduction to Computer Science (C Weeks)",
          url: "https://cs50.harvard.edu/x/",
        },
        youtube: [
          { title: "C Programming Tutorial for Beginners", url: "https://youtu.be/KJgsSFOSQv0" },
          { title: "C Language Full Course with Notes & Projects", url: "https://youtu.be/7Dh73z3icd8" },
          { title: "Pointers in C / C++ [Full Course]", url: "https://youtu.be/zuegQmMdy8M" },
          { title: "Pointers in C Explained with Visuals", url: "https://youtu.be/b4X4U1y4Vco" },
        ],
        careerPaths: ["Embedded Systems Developer", "Systems Programmer", "Game Developer"],
      },
      {
        id: "cpp",
        name: "C++ Programming",
        icon: "🔷",
        hours: "60h",
        level: "Beginner",
        description:
          "Modern C++ (C++17/20), STL, Object-Oriented Architecture, Smart Pointers, and High-Performance Systems.",
        learningPath: [
          { step: 1, title: "Modern C++ & STL Mastery", level: "Beginner" },
        ],
        bestCourse: {
          label: "C++ Master Series by The Cherno",
          url: "https://www.youtube.com/playlist?list=PLlrATfBNZ98dudnM48yfGUldqGD0S4G6b",
        },
        youtube: [
          { title: "C++ Master Series by The Cherno", url: "https://www.youtube.com/playlist?list=PLlrATfBNZ98dudnM48yfGUldqGD0S4G6b" },
          { title: "C++ Tutorial for Beginners — Full Course", url: "https://youtu.be/vLnPwxZdW4Y" },
          { title: "C++ Full Course | Complete College Curriculum", url: "https://youtu.be/z9bZufPHFLU" },
        ],
        careerPaths: ["Game Developer", "Systems Engineer", "High-Frequency Trading Developer"],
      },
      {
        id: "java",
        name: "Java Programming",
        icon: "☕",
        hours: "65h",
        level: "Beginner",
        description:
          "Enterprise Java, JVM Architecture, OOP Design Patterns, Collections Framework, Multithreading, and Spring Boot.",
        learningPath: [
          { step: 1, title: "Java OOP & Collections Framework", level: "Beginner" },
        ],
        bestCourse: {
          label: "Java Full Course for Beginners",
          url: "https://www.youtube.com/watch?v=BGTx91t8q50",
        },
        youtube: [
          { title: "Java Full Course for Beginners", url: "https://youtu.be/BGTx91t8q50" },
          { title: "Complete Java + DSA + Interview Preparation Bootcamp", url: "https://www.youtube.com/playlist?list=PL9gnSGHSqcnr_DxHsP7AW9ftq0AtAyYqJ" },
          { title: "Java Full Course with Placement Notes", url: "https://youtu.be/yRpLlJmRo2w" },
        ],
        careerPaths: ["Backend Java Developer", "Android Developer", "Enterprise Engineer"],
      },
      {
        id: "python",
        name: "Python Programming",
        icon: "🐍",
        hours: "50h",
        level: "Beginner",
        description:
          "Python 3, Data Structures, OOP, Functional Paradigms, AsyncIO, and AI scripting.",
        learningPath: [
          { step: 1, title: "Python Core, Functions & Data Structures", level: "Beginner" },
        ],
        bestCourse: {
          label: "Python Tutorial for Beginners [Full Course]",
          url: "https://www.youtube.com/watch?v=_uQrJ0TkZlc",
        },
        youtube: [
          { title: "Python Tutorial for Beginners [Full Course]", url: "https://youtu.be/_uQrJ0TkZlc" },
          { title: "Python for Beginners — Full Course", url: "https://youtu.be/rfscVS0vtbw" },
          { title: "Python 100 Days of Code Bootcamp", url: "https://www.youtube.com/playlist?list=PLu0W_9lII9agwh1XjRt242xIpHhPT2llg" },
        ],
        careerPaths: ["Data Scientist", "ML Engineer", "Backend Developer", "Automation Engineer"],
      },
      {
        id: "javascript",
        name: "JavaScript",
        icon: "🟨",
        hours: "55h",
        level: "Beginner",
        description:
          "Modern ECMAScript (ES6+), Async Event Loop, Closures, DOM Manipulation, Fetch API, Promises, and Modular Architecture.",
        learningPath: [
          { step: 1, title: "Modern JS (ES6+), Closures & Async Event Loop", level: "Beginner" },
        ],
        bestCourse: {
          label: "JavaScript Crash Course for Beginners",
          url: "https://www.youtube.com/watch?v=hdI2bqOjy3c",
        },
        youtube: [
          { title: "JavaScript Crash Course for Beginners", url: "https://youtu.be/hdI2bqOjy3c" },
          { title: "Modern JavaScript Tutorial (Complete Playlist)", url: "https://www.youtube.com/playlist?list=PL4cUxeGkcC9haFPT7J25Q9GRB_ZAtI617" },
          { title: "JavaScript Full Course with Modern ES6+ Notes", url: "https://www.youtube.com/playlist?list=PLu0W_9lII9ahR1BLWXxgSlL4y9iQBnLpR" },
        ],
        careerPaths: ["Frontend Developer", "Full-Stack Developer", "Web Consultant"],
      },
      {
        id: "html-css",
        name: "HTML / CSS",
        icon: "🌈",
        hours: "40h",
        level: "Beginner",
        description:
          "Semantic HTML5, CSS3, Flexbox, Grid, Responsive Design, CSS Variables, Animations, and Accessibility (a11y).",
        learningPath: [
          { step: 1, title: "Semantic HTML5, Flexbox & CSS Grid Mastery", level: "Beginner" },
        ],
        bestCourse: {
          label: "HTML & CSS Full Course — Beginner to Pro",
          url: "https://youtu.be/mU6anWqZJcc",
        },
        youtube: [
          { title: "CSS Demystified & Responsive Web Design", url: "https://www.youtube.com/kepowob" },
          { title: "HTML & CSS Full Course — Beginner to Pro", url: "https://youtu.be/mU6anWqZJcc" },
          { title: "HTML & CSS Complete Tutorial with Real Projects", url: "https://www.youtube.com/playlist?list=PLu0W_9lII9agiCUZYRsvtGTXdxkzPyItg" },
        ],
        careerPaths: ["Frontend Developer", "UI Designer", "Web Developer"],
      },
    ],
  },
  {
    id: "core-cs",
    title: "Core Computer Science",
    icon: "🧠",
    color: "#A78BFA",
    gradient: "from-violet-600/20 to-purple-600/10",
    border: "border-violet-500/30",
    tagColor: "bg-violet-500/10 text-violet-300 border-violet-500/30",
    description:
      "DSA, SQL, DBMS, Operating Systems, Computer Networks, OOP, and System Design — the backbone of software engineering.",
    subjects: [
      {
        id: "dsa",
        name: "DSA",
        icon: "⚡",
        hours: "100h",
        level: "Intermediate",
        description:
          "Arrays, Linked Lists, Trees, Graphs, Dynamic Programming, Greedy Algorithms, and Big-O complexity.",
        learningPath: [
          { step: 1, title: "Arrays, Two-Pointers & Sliding Window", level: "Beginner" },
        ],
        bestCourse: {
          label: "A2Z DSA Full Course Playlist",
          url: "https://www.youtube.com/@takeUforward",
        },
        youtube: [
          { title: "A2Z DSA Full Course Playlist", url: "https://www.youtube.com/@takeUforward" },
          { title: "NeetCode 150 — Arrays & Hashing Masterclass", url: "https://www.youtube.com/@NeetCode" },
          { title: "Data Structures & Algorithms in Java / C++", url: "https://www.youtube.com/playlist?list=PL9gnSGHSqcnr_DxHsP7AW9ftq0AtAyYqJ" },
        ],
        careerPaths: ["Software Engineer", "Backend Developer", "Competitive Programmer"],
      },
      {
        id: "sql",
        name: "SQL",
        icon: "🗄️",
        hours: "45h",
        level: "Beginner",
        description:
          "Relational Queries, Complex JOINs, Aggregations, Window Functions, CTEs, Subqueries, Indexing, and Query Optimization.",
        learningPath: [
          { step: 1, title: "SQL Queries, JOINs, Group By & Window Functions", level: "Beginner" },
        ],
        bestCourse: {
          label: "SQL Tutorial — Full Database Course for Beginners",
          url: "https://www.youtube.com/watch?v=HXV3zeQKqGY",
        },
        youtube: [
          { title: "SQL Tutorial — Full Database Course for Beginners", url: "https://youtu.be/HXV3zeQKqGY" },
          { title: "Complete SQL Mastery Course", url: "https://youtu.be/7S_tz1z_5bA" },
          { title: "SQL & MySQL Full Course in One Video", url: "https://youtu.be/hlGoQC332VM" },
        ],
        careerPaths: ["Data Analyst", "Backend Developer", "Data Engineer"],
      },
      {
        id: "dbms",
        name: "DBMS",
        icon: "🔗",
        hours: "40h",
        level: "Beginner",
        description:
          "Relational Theory, ACID Transactions, Concurrency Control (2PL, MVCC), Normalization (1NF to BCNF), Indexing, and WAL.",
        learningPath: [
          { step: 1, title: "ACID Properties, Normalization & Concurrency Control", level: "Beginner" },
        ],
        bestCourse: {
          label: "DBMS Complete Playlist for College & Gate",
          url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiFAN6I8C9azFc4AxKsHRept",
        },
        youtube: [
          { title: "DBMS Complete Playlist for College & Gate", url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiFAN6I8C9azFc4AxKsHRept" },
          { title: "Database Design Course — Learn relational database design", url: "https://youtu.be/ztHopE5Wnpc" },
        ],
        careerPaths: ["Database Administrator", "Backend Developer", "Data Engineer"],
      },
      {
        id: "os",
        name: "Operating Systems",
        icon: "🖥️",
        hours: "50h",
        level: "Beginner",
        description:
          "Processes, Threads, CPU Scheduling, Virtual Memory, Paging, Page Replacement, Semaphores, Mutexes, Deadlocks, and File Systems.",
        learningPath: [
          { step: 1, title: "Processes, Virtual Memory & Synchronization", level: "Beginner" },
        ],
        bestCourse: {
          label: "Operating Systems Full Course Playlist",
          url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiGz9donHRrE9I3Mwn6XdP8p",
        },
        youtube: [
          { title: "Operating Systems Full Course Playlist", url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiGz9donHRrE9I3Mwn6XdP8p" },
          { title: "Operating Systems Process Synchronization & Semaphores", url: "https://www.youtube.com/@AbdulBari" },
        ],
        careerPaths: ["Systems Programmer", "Embedded Developer", "DevOps Engineer"],
      },
      {
        id: "networks",
        name: "Computer Networks",
        icon: "🌐",
        hours: "45h",
        level: "Beginner",
        description:
          "OSI Model, TCP/IP Suite, DNS, HTTP/HTTPS, TCP Handshake, UDP, Routing, Subnetting, TLS 1.3, WebSockets, and Network Security.",
        learningPath: [
          { step: 1, title: "OSI & TCP/IP Models, TCP 3-Way Handshake & HTTP/3", level: "Beginner" },
        ],
        bestCourse: {
          label: "Computer Networks Full Course Playlist",
          url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiGFBD2-2joCpWOLUrDLvVV_",
        },
        youtube: [
          { title: "Computer Networks Full Course Playlist", url: "https://www.youtube.com/playlist?list=PLxCzCOWd7aiGFBD2-2joCpWOLUrDLvVV_" },
          { title: "Computer Networking Course for Beginners", url: "https://www.youtube.com/playlist?list=PLIhvC56v63IJVXv0GJcl9vO5bd3Z_87J7" },
        ],
        careerPaths: ["Network Engineer", "Security Engineer", "Cloud Engineer"],
      },
      {
        id: "oop",
        name: "OOP & Design Patterns",
        icon: "🧩",
        hours: "35h",
        level: "Beginner",
        description:
          "Encapsulation, Inheritance, Polymorphism, Abstraction, SOLID Principles, and Gang of Four (GoF) Design Patterns.",
        learningPath: [
          { step: 1, title: "SOLID Principles & Core Design Patterns", level: "Beginner" },
        ],
        bestCourse: {
          label: "Design Patterns in Object Oriented Programming",
          url: "https://www.youtube.com/watch?v=tv-_1er1mWI",
        },
        youtube: [
          { title: "Design Patterns in Object Oriented Programming", url: "https://youtu.be/tv-_1er1mWI" },
          { title: "Object Oriented Programming in One Video", url: "https://youtu.be/bSrm9RXwBaI" },
        ],
        careerPaths: ["Software Architect", "Senior Developer", "Backend Engineer"],
      },
      {
        id: "system-design",
        name: "System Design",
        icon: "🏗️",
        hours: "60h",
        level: "Beginner",
        description:
          "Scalability, Load Balancing, Caching (Redis), Sharding, CAP Theorem, Rate Limiting, Message Queues (Kafka), and Microservices.",
        learningPath: [
          { step: 1, title: "Scalability Fundamentals, Caching & Distributed Systems", level: "Beginner" },
        ],
        bestCourse: {
          label: "System Design Interview by ByteByteGo (Alex Xu)",
          url: "https://www.youtube.com/@ByteByteGo",
        },
        youtube: [
          { title: "System Design Interview by ByteByteGo (Alex Xu)", url: "https://www.youtube.com/@ByteByteGo" },
          { title: "System Design Interview Concepts & Case Studies", url: "https://www.youtube.com/@gkcs" },
        ],
        careerPaths: ["Solutions Architect", "Staff Engineer", "Principal Engineer"],
      },
    ],
  },
  {
    id: "web-devops",
    title: "Web Development & DevOps",
    icon: "🌐",
    color: "#34D399",
    gradient: "from-emerald-600/20 to-teal-600/10",
    border: "border-emerald-500/30",
    tagColor: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    description:
      "Git, Full-Stack Web Engineering, React, Node.js, Cloud (AWS), and DevOps with Docker & Kubernetes.",
    subjects: [
      {
        id: "git",
        name: "Git & GitHub",
        icon: "🔀",
        hours: "20h",
        level: "Beginner",
        description:
          "Version Control, Branching Models (GitFlow/Trunk-based), Merging, Rebasing, Conflict Resolution, PRs, and GitHub Actions CI/CD.",
        learningPath: [
          { step: 1, title: "Git Fundamentals, Branching & Pull Request Workflows", level: "Beginner" },
        ],
        bestCourse: {
          label: "Complete Git and GitHub Tutorial with Hands-on Lab",
          url: "https://www.youtube.com/watch?v=apGV9Kg7ics",
        },
        youtube: [
          { title: "Complete Git and GitHub Tutorial with Hands-on Lab", url: "https://youtu.be/apGV9Kg7ics" },
          { title: "Git & GitHub Crash Course for Beginners", url: "https://youtu.be/SWYqp7iY_Tc" },
          { title: "Git & GitHub Tutorial in Hindi with Notes", url: "https://youtu.be/gwWKnnCMQ5c" },
        ],
        careerPaths: ["Every Software Engineer", "DevOps Engineer", "Open Source Contributor"],
      },
      {
        id: "web-dev",
        name: "Web Development",
        icon: "🖥️",
        hours: "80h",
        level: "Beginner",
        description:
          "Full-Stack Web Engineering: Client-Server Architecture, REST APIs, JSON, Authentication (JWT/OAuth), SSR/SSG, and Deployment.",
        learningPath: [
          { step: 1, title: "Full-Stack Web Architecture & RESTful API Engineering", level: "Beginner" },
        ],
        bestCourse: {
          label: "The Complete 2026 Web Development Bootcamp",
          url: "https://www.youtube.com/watch?v=zJSY8tbf_ys",
        },
        youtube: [
          { title: "The Complete 2026 Web Development Bootcamp", url: "https://youtu.be/zJSY8tbf_ys" },
          { title: "Web Development In 2026 — A Practical Guide", url: "https://youtu.be/0pThnRneDjw" },
          { title: "Sigma Web Development Course (130+ Videos)", url: "https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w" },
        ],
        careerPaths: ["Full-Stack Engineer", "Frontend Developer", "Backend Developer"],
      },
      {
        id: "react",
        name: "React",
        icon: "⚛️",
        hours: "50h",
        level: "Beginner",
        description:
          "Component Architecture, Virtual DOM, Hooks, Context API, Custom Hooks, and React 19 Actions.",
        learningPath: [
          { step: 1, title: "React Hooks, State Management & Component Lifecycle", level: "Beginner" },
        ],
        bestCourse: {
          label: "Learn React 19 — Full Course for Beginners",
          url: "https://www.youtube.com/watch?v=bMknfKXIFA8",
        },
        youtube: [
          { title: "Learn React 19 — Full Course for Beginners", url: "https://youtu.be/bMknfKXIFA8" },
          { title: "React Tutorial for Beginners", url: "https://youtu.be/SqcY0GlETPk" },
          { title: "Complete React.js Course in Hindi (with Real Projects)", url: "https://www.youtube.com/playlist?list=PLu0W_9lII9agx63oZnT6IyhcMIbUMNMdt" },
        ],
        careerPaths: ["Frontend React Engineer", "Full-Stack Developer (Next.js)", "Mobile App Developer (React Native)"],
      },
      {
        id: "nodejs",
        name: "Node.js",
        icon: "🟢",
        hours: "55h",
        level: "Beginner",
        description:
          "V8 Engine, Libuv, Async I/O, Event Emitter, Streams, Buffers, Express.js / Fastify, Middleware, and Microservices.",
        learningPath: [
          { step: 1, title: "Node.js Architecture, Event Loop & Express Middleware", level: "Beginner" },
        ],
        bestCourse: {
          label: "Node.js and Express.js — Full Course",
          url: "https://www.youtube.com/watch?v=Oe421EPjeBE",
        },
        youtube: [
          { title: "Node.js and Express.js — Full Course", url: "https://youtu.be/Oe421EPjeBE" },
          { title: "Node.js Tutorial for Beginners: Learn Node in 1 Hour", url: "https://youtu.be/TlB_eWDSMt4" },
        ],
        careerPaths: ["Backend Software Engineer", "Full-Stack Developer", "API Architect"],
      },
      {
        id: "cloud",
        name: "Cloud (AWS)",
        icon: "☁️",
        hours: "50h",
        level: "Beginner",
        description:
          "Cloud Architecture, Compute (EC2, Cloud Run, Lambda), Storage (S3), Networking (VPC, Subnets, IAM), and Serverless.",
        learningPath: [
          { step: 1, title: "Cloud Architecture, Compute, Object Storage & IAM", level: "Beginner" },
        ],
        bestCourse: {
          label: "AWS Certified Cloud Practitioner Training [Full Course]",
          url: "https://www.youtube.com/watch?v=SOTamWNgDKc",
        },
        youtube: [
          { title: "AWS Certified Cloud Practitioner Training [Full Course]", url: "https://youtu.be/SOTamWNgDKc" },
          { title: "AWS Cloud Crash Course for Beginners", url: "https://youtu.be/0yboPn4mxPE" },
        ],
        careerPaths: ["Cloud Solutions Architect", "DevOps Engineer", "Backend Cloud Engineer"],
      },
      {
        id: "devops",
        name: "DevOps",
        icon: "🐳",
        hours: "60h",
        level: "Beginner",
        description:
          "Docker Containers, Kubernetes (K8s), CI/CD Pipelines, Infrastructure as Code (Terraform), Monitoring (Prometheus/Grafana).",
        learningPath: [
          { step: 1, title: "Docker Containers, Kubernetes & CI/CD Pipelines", level: "Beginner" },
        ],
        bestCourse: {
          label: "Docker and Kubernetes Tutorial for Beginners",
          url: "https://www.youtube.com/c/TechWorldwithNana",
        },
        youtube: [
          { title: "Docker and Kubernetes Tutorial for Beginners", url: "https://www.youtube.com/c/TechWorldwithNana" },
          { title: "Complete DevOps Bootcamp (Linux, Git, Docker, K8s, CI/CD)", url: "https://www.youtube.com/playlist?list=PL9gnSGHSqcnoqBXdMwUTjGgi2c-2GmOAb" },
          { title: "DevOps Full Course in Hindi (Docker, K8s, Jenkins)", url: "https://www.youtube.com/playlist?list=PLlfy9GuhzF9E0kG_k0Jv7W_Q_qK0eZ3pG" },
        ],
        careerPaths: ["DevOps Engineer", "SRE", "Platform Engineer", "Cloud Engineer"],
      },
    ],
  },
  {
    id: "ai-ml",
    title: "AI, ML & Data Science",
    icon: "🤖",
    color: "#F5A623",
    gradient: "from-amber-600/20 to-orange-600/10",
    border: "border-amber-500/30",
    tagColor: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    description:
      "AI foundations, Machine Learning, Deep Learning, Data Science, Generative AI, and Cybersecurity.",
    subjects: [
      {
        id: "ai",
        name: "Artificial Intelligence",
        icon: "🧠",
        hours: "50h",
        level: "Beginner",
        description:
          "AI Foundations, State-Space Search (A*, Minimax), Constraint Satisfaction, Knowledge Representation, and Logic Reasoning.",
        learningPath: [
          { step: 1, title: "State-Space Search, A* Algorithm & Minimax Game Theory", level: "Beginner" },
        ],
        bestCourse: {
          label: "Harvard CS50 AI Full Course Lecture Series",
          url: "https://www.youtube.com/watch?v=5NgNicANyjM",
        },
        youtube: [
          { title: "Harvard CS50 AI Full Course Lecture Series", url: "https://youtu.be/5NgNicANyjM" },
          { title: "Complete Artificial Intelligence Roadmap & Basics", url: "https://youtu.be/JMUxmLyrhSk" },
        ],
        careerPaths: ["AI Research Scientist", "AI Engineer", "Robotics Algorithm Engineer"],
      },
      {
        id: "ml",
        name: "Machine Learning",
        icon: "🤖",
        hours: "70h",
        level: "Beginner",
        description:
          "Supervised Learning, Unsupervised Learning, Scikit-Learn, Regression, Decision Trees, Random Forests, SVMs, PCA, and Clustering.",
        learningPath: [
          { step: 1, title: "Supervised Learning, Model Evaluation & Scikit-Learn", level: "Beginner" },
        ],
        bestCourse: {
          label: "StatQuest with Josh Starmer: Machine Learning Fundamentals",
          url: "https://www.youtube.com/@statquest",
        },
        youtube: [
          { title: "StatQuest with Josh Starmer: ML Fundamentals", url: "https://www.youtube.com/@statquest" },
          { title: "Complete Machine Learning Playlist (Beginner to Advanced)", url: "https://www.youtube.com/playlist?list=PLZoTAELRMXVPBTrWtJkn3wVQxZkmTXGwe" },
        ],
        careerPaths: ["ML Engineer", "Data Scientist", "Applied AI Scientist"],
      },
      {
        id: "deep-learning",
        name: "Deep Learning",
        icon: "🔮",
        hours: "80h",
        level: "Beginner",
        description:
          "Neural Networks, PyTorch, Backpropagation, CNNs, RNNs/LSTMs, Transformers, Attention Mechanism, and GPU Optimization.",
        learningPath: [
          { step: 1, title: "Deep Neural Networks, Backpropagation & PyTorch", level: "Beginner" },
        ],
        bestCourse: {
          label: "Neural Networks & Backpropagation Visual Masterclass",
          url: "https://www.youtube.com/playlist?list=PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi",
        },
        youtube: [
          { title: "Neural Networks & Backpropagation Visual Masterclass", url: "https://www.youtube.com/playlist?list=PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi" },
          { title: "Neural Networks: Zero to Hero by Andrej Karpathy", url: "https://www.youtube.com/playlist?list=PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ" },
          { title: "Complete Deep Learning with PyTorch in Hindi", url: "https://www.youtube.com/playlist?list=PLZoTAELRMXVPGU70ZGsckrMdr0FteeRUi" },
        ],
        careerPaths: ["Deep Learning Scientist", "Computer Vision Engineer", "NLP Research Engineer"],
      },
      {
        id: "data-science",
        name: "Data Science",
        icon: "📊",
        hours: "55h",
        level: "Beginner",
        description:
          "EDA, Pandas, NumPy, Data Cleaning, Matplotlib, Seaborn, Feature Engineering, and Statistical Inference.",
        learningPath: [
          { step: 1, title: "NumPy, Pandas & Exploratory Data Analysis (EDA)", level: "Beginner" },
        ],
        bestCourse: {
          label: "Pandas & Data Science Course for Beginners",
          url: "https://www.youtube.com/watch?v=vmEHCJofslg",
        },
        youtube: [
          { title: "Pandas & Data Science Course for Beginners", url: "https://youtu.be/vmEHCJofslg" },
          { title: "Complete Data Science Bootcamp Playlist (Hindi)", url: "https://www.youtube.com/playlist?list=PLZoTAELRMXVPgL14U_qQ_U2c_2aG_f-iN" },
        ],
        careerPaths: ["Data Scientist", "Data Analyst", "Business Intelligence Engineer"],
      },
      {
        id: "gen-ai",
        name: "Generative AI",
        icon: "✨",
        hours: "60h",
        level: "Beginner",
        description:
          "LLMs, Prompt Engineering, RAG (Retrieval-Augmented Generation), LangChain, Vector Databases (Chroma/Pinecone), Embeddings, and AI Agents.",
        learningPath: [
          { step: 1, title: "Prompt Engineering, Vector Embeddings & RAG Architecture", level: "Beginner" },
        ],
        bestCourse: {
          label: "LangChain and Vector Databases for Beginners",
          url: "https://www.youtube.com/watch?v=aywZrzNaKjs",
        },
        youtube: [
          { title: "LangChain and Vector Databases for Beginners", url: "https://youtu.be/aywZrzNaKjs" },
          { title: "Complete Generative AI Course with LangChain & RAG (Hindi)", url: "https://www.youtube.com/playlist?list=PLZoTAELRMXVPNhpy6u_rWfPBsKj9Iisoc" },
        ],
        careerPaths: ["Generative AI Engineer", "LLM Solutions Architect", "AI Agent Developer"],
      },
      {
        id: "cybersecurity",
        name: "Cybersecurity",
        icon: "🛡️",
        hours: "50h",
        level: "Beginner",
        description:
          "Information Security, OWASP Top 10, Cryptography (AES, RSA, Hashing), Network Penetration Testing, Threat Modeling, and Secure Coding.",
        learningPath: [
          { step: 1, title: "OWASP Top 10, Cryptography & Secure Web Application Defense", level: "Beginner" },
        ],
        bestCourse: {
          label: "Introduction to Cybersecurity — Full Course",
          url: "https://www.youtube.com/watch?v=U_P23SqJaDc",
        },
        youtube: [
          { title: "Introduction to Cybersecurity — Full Course", url: "https://youtu.be/U_P23SqJaDc" },
          { title: "Ethical Hacking & Cybersecurity Complete Series", url: "https://www.youtube.com/@DavidBombal" },
        ],
        careerPaths: ["Cybersecurity Analyst", "Penetration Tester", "Application Security Engineer"],
      },
    ],
  },
];

function LevelBadge({ level }) {
  const colors = {
    Beginner: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    Intermediate: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    Advanced: "bg-rose-500/10 text-rose-400 border-rose-500/30",
  };
  const key = Object.keys(colors).find((k) => level.includes(k)) || "Beginner";
  return (
    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${colors[key]}`}>
      {level}
    </span>
  );
}

function YoutubeIcon() {
  return (
    <svg className="w-3.5 h-3.5 shrink-0 text-rose-400" viewBox="0 0 24 24" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V9.01a8.22 8.22 0 0 0 4.84 1.56V7.12a4.85 4.85 0 0 1-1.07-.43z"/>
    </svg>
  );
}

export default function Roadmaps() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [expandedSubject, setExpandedSubject] = useState(null);
  const [activeVideo, setActiveVideo] = useState(null);

  const filteredRoadmaps =
    activeCategory === "all"
      ? ROADMAPS
      : ROADMAPS.filter((r) => r.id === activeCategory);

  const totalSubjects = ROADMAPS.reduce((acc, r) => acc + r.subjects.length, 0);
  const totalHours = ROADMAPS.reduce(
    (acc, r) => acc + r.subjects.reduce((a, s) => a + (parseInt(s.hours) || 0), 0),
    0
  );

  return (
    <div className="min-h-screen flex bg-[#080B14] text-slate-100 selection:bg-violet-500/30 font-sans">
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 bg-[#080B14] relative overflow-hidden">
        <TopBar title="Learning Roadmaps" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          {/* Header */}
          <div className="pb-4 border-b border-slate-800/80">
            <h1 className="font-display font-bold text-2xl text-white">
              Learning Roadmaps
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {totalSubjects} subjects across 4 domains ·{" "}
              <span className="text-violet-400 font-semibold">{totalHours}+ hours</span> of curated content · 99 YouTube resources
            </p>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {ROADMAPS.map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveCategory(activeCategory === r.id ? "all" : r.id)}
                className={`rounded-2xl p-4 border text-left transition-all duration-200 ${
                  activeCategory === r.id
                    ? `bg-gradient-to-br ${r.gradient} ${r.border}`
                    : "bg-[#121829]/80 border-slate-800 hover:border-slate-700"
                }`}
              >
                <span className="text-2xl">{r.icon}</span>
                <p className="text-xs font-bold text-slate-200 mt-2 leading-tight">{r.title}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{r.subjects.length} subjects</p>
              </button>
            ))}
          </div>

          {/* Show all filter */}
          {activeCategory !== "all" && (
            <button
              onClick={() => setActiveCategory("all")}
              className="text-xs text-violet-400 hover:text-violet-300 hover:underline font-medium"
            >
              ← Show all roadmaps
            </button>
          )}

          {/* Roadmap Sections */}
          {filteredRoadmaps.map((roadmap) => (
            <section key={roadmap.id} className="space-y-4">
              {/* Section Header */}
              <div
                className={`rounded-2xl p-4 bg-gradient-to-r ${roadmap.gradient} border ${roadmap.border} flex items-center gap-4`}
              >
                <span className="text-3xl">{roadmap.icon}</span>
                <div className="flex-1 min-w-0">
                  <h2 className="font-display font-bold text-lg text-white">{roadmap.title}</h2>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{roadmap.description}</p>
                </div>
                <span
                  className="text-xs font-mono font-bold px-3 py-1 rounded-full border"
                  style={{ color: roadmap.color, borderColor: `${roadmap.color}40`, backgroundColor: `${roadmap.color}10` }}
                >
                  {roadmap.subjects.length} subjects
                </span>
              </div>

              {/* Subjects */}
              <div className="space-y-3">
                {roadmap.subjects.map((subject, idx) => {
                  const key = `${roadmap.id}-${subject.id}`;
                  const isExpanded = expandedSubject === key;
                  return (
                    <div
                      key={subject.id}
                      className="rounded-2xl bg-[#121829]/95 border border-slate-800 overflow-hidden hover:border-slate-700 transition-all duration-200"
                    >
                      {/* Subject Header (always visible) */}
                      <button
                        onClick={() => setExpandedSubject(isExpanded ? null : key)}
                        className="w-full flex items-center gap-4 p-4 text-left group"
                      >
                        {/* Step Number */}
                        <div
                          className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border"
                          style={{
                            color: roadmap.color,
                            borderColor: `${roadmap.color}40`,
                            backgroundColor: `${roadmap.color}10`,
                          }}
                        >
                          {idx + 1}
                        </div>

                        <span className="text-2xl shrink-0">{subject.icon}</span>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-white group-hover:text-violet-300 transition-colors">
                              {subject.name}
                            </span>
                            <LevelBadge level={subject.level} />
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">{subject.description}</p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/learn/${subject.id}`);
                            }}
                            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-violet-600/20 hover:bg-violet-600 text-violet-300 hover:text-white border border-violet-500/40 text-xs font-semibold transition-all"
                          >
                            <span>Learn</span>
                            <span>→</span>
                          </button>
                          <span className="text-xs font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800">
                            {subject.hours}
                          </span>
                          <svg
                            className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                            fill="none" stroke="currentColor" viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </button>

                      {/* Expanded Content */}
                      {isExpanded && (
                        <div className="border-t border-slate-800/80 p-5 space-y-5 animate-fadeIn bg-[#0c101d]/60">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            {/* Learning Path */}
                            <div className="bg-[#121829]/60 p-4 rounded-2xl border border-slate-800/60">
                              <h4 className="text-[11px] font-mono uppercase font-bold text-slate-400 mb-2.5 tracking-widest flex items-center justify-between">
                                <span>📚 Learning Path</span>
                                <span className="text-violet-400 font-normal">{subject.learningPath.length} steps</span>
                              </h4>
                              <ol className="space-y-2">
                                {subject.learningPath.map((step) => (
                                  <li key={step.step} className="flex items-start justify-between gap-2 text-xs bg-[#080B14]/40 p-2 rounded-xl border border-slate-800/40">
                                    <div className="flex items-start gap-2 min-w-0">
                                      <span
                                        className="h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5"
                                        style={{ backgroundColor: `${roadmap.color}20`, color: roadmap.color }}
                                      >
                                        {step.step}
                                      </span>
                                      <span className="text-slate-300 leading-relaxed font-medium">
                                        {step.title}
                                      </span>
                                    </div>
                                    <LevelBadge level={step.level} />
                                  </li>
                                ))}
                              </ol>
                            </div>

                            {/* Career Paths */}
                            <div className="bg-[#121829]/60 p-4 rounded-2xl border border-slate-800/60 flex flex-col justify-between">
                              <div>
                                <h4 className="text-[11px] font-mono uppercase font-bold text-slate-400 mb-2.5 tracking-widest">
                                  🎯 Career Roles & Outcomes
                                </h4>
                                <div className="flex flex-wrap gap-1.5">
                                  {subject.careerPaths.map((cp) => (
                                    <span
                                      key={cp}
                                      className={`text-[10px] px-2.5 py-1 rounded-lg border font-medium ${roadmap.tagColor}`}
                                    >
                                      {cp}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              <div className="pt-4 mt-4 border-t border-slate-800/60">
                                <button
                                  type="button"
                                  onClick={() => navigate(`/learn/${subject.id}`)}
                                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md hover:scale-[1.01] transition-all text-center flex items-center justify-center gap-2"
                                >
                                  <span>Launch Interactive Workspace</span>
                                  <span>→</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Best Course */}
                          <div className="bg-[#121829]/60 p-4 rounded-2xl border border-slate-800/60">
                            <h4 className="text-[11px] font-mono uppercase font-bold text-slate-400 mb-2 tracking-widest">
                              ⭐ Recommended Primary Course
                            </h4>
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <div className="flex items-center gap-2 text-xs text-cyan-400 font-medium">
                                <YoutubeIcon />
                                <span>{subject.bestCourse.label}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveVideo({
                                      url: subject.bestCourse.url,
                                      title: subject.bestCourse.label,
                                      subjectName: subject.name,
                                    })
                                  }
                                  className="px-3 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-semibold transition-all flex items-center gap-1.5"
                                >
                                  <span>Watch Video ▶</span>
                                </button>
                                <a
                                  href={subject.bestCourse.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-slate-400 hover:text-slate-200"
                                  title="Open in new tab"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              </div>
                            </div>
                          </div>

                          {/* YouTube Resources */}
                          <div className="bg-[#121829]/60 p-4 rounded-2xl border border-slate-800/60">
                            <h4 className="text-[11px] font-mono uppercase font-bold text-slate-400 mb-2.5 tracking-widest">
                              🎬 YouTube Curated Video Lectures ({subject.youtube.length})
                            </h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {subject.youtube.map((vid, i) => (
                                <div
                                  key={i}
                                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#080B14]/60 border border-slate-800/60 hover:border-slate-700 transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <YoutubeIcon />
                                    <span className="text-xs text-slate-200 truncate font-medium">{vid.title}</span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setActiveVideo({
                                          url: vid.url,
                                          title: vid.title,
                                          subjectName: subject.name,
                                        })
                                      }
                                      className="px-2 py-0.5 rounded-md bg-violet-600/20 hover:bg-violet-600 text-violet-300 hover:text-white border border-violet-500/30 text-[11px] font-medium transition-all"
                                    >
                                      Play ▶
                                    </button>
                                    <a
                                      href={vid.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 text-slate-500 hover:text-slate-300"
                                      title="Open YouTube"
                                    >
                                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                      </svg>
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />

      {activeVideo && (
        <VideoPlayerModal
          video={activeVideo}
          onClose={() => setActiveVideo(null)}
          onOpenWorkspace={(subjId) => {
            setActiveVideo(null);
            navigate(`/learn/${subjId}`);
          }}
        />
      )}
    </div>
  );
}

function VideoPlayerModal({ video, onClose, onOpenWorkspace }) {
  const embedUrl = getYouTubeEmbedUrl(video.url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl rounded-3xl bg-[#0d1117] border border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-[#121829]">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-violet-400 font-bold">
              {video.subjectName || "Curated Lecture"}
            </span>
            <h3 className="font-bold text-base text-white truncate max-w-lg">{video.title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Video Player */}
        <div className="p-5 space-y-4">
          <div className="rounded-2xl overflow-hidden border border-slate-800 aspect-video bg-black shadow-inner">
            {embedUrl ? (
              <iframe
                src={embedUrl}
                title={video.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <p className="text-slate-300 font-medium">Video URL could not be embedded directly.</p>
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  Open on YouTube ↗
                </a>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="text-xs text-slate-400 font-mono">
              Curated Open Educational Resource
            </span>
            <div className="flex gap-2">
              <a
                href={video.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl border border-slate-700 hover:border-slate-600 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                <span>YouTube</span>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
              <button
                type="button"
                onClick={() => onOpenWorkspace(video.subjectName ? video.subjectName.toLowerCase().replace(/\s+/g, "-") : "python-functions")}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md transition-all"
              >
                Open in Workspace →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
