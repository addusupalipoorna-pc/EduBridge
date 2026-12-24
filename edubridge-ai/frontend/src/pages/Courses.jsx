import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import RoadmapTracksPanel from "../components/RoadmapTracksPanel.jsx";
import { getYouTubeEmbedUrl } from "../utils/youtube.js";

const COURSES = [
  // ── Programming Languages ──────────────────────────────────────────────────
  {
    id: "c-programming",
    title: "C Programming",
    category: "Programming",
    level: "Beginner → Intermediate",
    topicsCount: 2,
    hours: "48h",
    progress: 0,
    activeTopicId: "c-programming",
    icon: "⚙️",
    color: "#60A5FA",
    description:
      "Master low-level systems programming, memory management, pointers, and performance-critical computing.",
    tags: ["Pointers", "Memory", "Structs", "Systems"],
    bestCourse: {
      label: "C Programming Tutorial for Beginners — Full Course",
      url: "https://www.youtube.com/watch?v=KJgsSFOSQv0",
    },
  },
  {
    id: "cpp-programming",
    title: "C++ Programming",
    category: "Programming",
    level: "Beginner",
    topicsCount: 2,
    hours: "60h",
    progress: 0,
    activeTopicId: "cpp-programming",
    icon: "🔷",
    color: "#818CF8",
    description:
      "Modern C++ (C++17/20), STL, Object-Oriented Architecture, Smart Pointers, and High-Performance Systems.",
    tags: ["OOP", "STL", "Templates", "Smart Pointers"],
    bestCourse: {
      label: "C++ Master Series by The Cherno",
      url: "https://www.youtube.com/watch?v=vLnPwxZdW4Y",
    },
  },
  {
    id: "java-programming",
    title: "Java Programming",
    category: "Programming",
    level: "Beginner",
    topicsCount: 2,
    hours: "65h",
    progress: 0,
    activeTopicId: "java-programming",
    icon: "☕",
    color: "#F97316",
    description:
      "Enterprise Java, JVM Architecture, OOP Design Patterns, Collections Framework, Multithreading, and Spring Boot foundations.",
    tags: ["OOP", "Collections", "Multithreading", "Spring"],
    bestCourse: {
      label: "Java Full Course for Beginners",
      url: "https://www.youtube.com/watch?v=BGTx91t8q50",
    },
  },
  {
    id: "python-programming",
    title: "Python Programming",
    category: "Programming",
    level: "Beginner",
    topicsCount: 4,
    hours: "50h",
    progress: 0,
    activeTopicId: "python-functions",
    icon: "🐍",
    color: "#2DD4E8",
    description:
      "Python 3, Data Structures, OOP, Functional Paradigms, Virtual Environments, Generators, AsyncIO, and AI scripting.",
    tags: ["Functions", "OOP", "AsyncIO", "Generators"],
    bestCourse: {
      label: "Python Tutorial for Beginners [Full Course]",
      url: "https://www.youtube.com/watch?v=_uQrJ0TkZlc",
    },
  },
  {
    id: "javascript",
    title: "JavaScript",
    category: "Programming",
    level: "Beginner",
    topicsCount: 2,
    hours: "55h",
    progress: 0,
    activeTopicId: "javascript",
    icon: "🟨",
    color: "#FBBF24",
    description:
      "Modern ECMAScript (ES6+), Async Event Loop, Closures, DOM Manipulation, Fetch API, Promises, and Modular Architecture.",
    tags: ["ES6+", "Promises", "DOM", "Fetch"],
    bestCourse: {
      label: "JavaScript Crash Course for Beginners",
      url: "https://www.youtube.com/watch?v=hdI2bqOjy3c",
    },
  },
  {
    id: "html-css",
    title: "HTML / CSS",
    category: "Programming",
    level: "Beginner",
    topicsCount: 2,
    hours: "40h",
    progress: 0,
    activeTopicId: "html-css",
    icon: "🌈",
    color: "#34D399",
    description:
      "Semantic HTML5, CSS3, Flexbox, Grid, Responsive Design, CSS Variables, Animations, Accessibility (a11y), and Modern Layout Systems.",
    tags: ["Flexbox", "Grid", "a11y", "Responsive"],
    bestCourse: {
      label: "HTML & CSS Full Course — Beginner to Pro",
      url: "https://www.youtube.com/watch?v=mU6anWqZJcc",
    },
  },

  // ── Core Computer Science ──────────────────────────────────────────────────
  {
    id: "dsa",
    title: "Data Structures & Algorithms",
    category: "Computer Science",
    level: "Intermediate",
    topicsCount: 3,
    hours: "100h",
    progress: 45,
    activeTopicId: "dsa",
    icon: "⚡",
    color: "#8B6BFF",
    description:
      "Arrays, Linked Lists, Trees, Graphs, Dynamic Programming, Greedy Algorithms, and Asymptotic Complexity (Big-O).",
    tags: ["Trees", "Recursion", "DP", "Sorting"],
    bestCourse: {
      label: "A2Z DSA Full Course Playlist",
      url: "https://www.youtube.com/watch?v=rZ41y93P2Qo",
    },
  },
  {
    id: "sql",
    title: "SQL & Databases",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "45h",
    progress: 0,
    activeTopicId: "sql",
    icon: "🗄️",
    color: "#06B6D4",
    description:
      "Relational Queries, Complex JOINs, Aggregations, Window Functions, CTEs, Subqueries, Indexing, and Query Optimization.",
    tags: ["JOINs", "Window Functions", "CTEs", "Indexes"],
    bestCourse: {
      label: "SQL Tutorial — Full Database Course for Beginners",
      url: "https://www.youtube.com/watch?v=HXV3zeQKqGY",
    },
  },
  {
    id: "dbms",
    title: "DBMS",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "40h",
    progress: 0,
    activeTopicId: "dbms",
    icon: "🔗",
    color: "#A78BFA",
    description:
      "Relational Theory, ACID Transactions, Concurrency Control (2PL, MVCC), Normalization (1NF to BCNF), Indexing, and WAL Logging.",
    tags: ["ACID", "Normalization", "MVCC", "Indexing"],
    bestCourse: {
      label: "DBMS Complete Playlist for College & Gate",
      url: "https://www.youtube.com/watch?v=kBdlM6hNDAE",
    },
  },
  {
    id: "operating-systems",
    title: "Operating Systems",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "50h",
    progress: 0,
    activeTopicId: "operating-systems",
    icon: "🖥️",
    color: "#F472B6",
    description:
      "Processes, Threads, CPU Scheduling, Virtual Memory, Paging, Page Replacement, Semaphores, Mutexes, Deadlocks, and File Systems.",
    tags: ["Processes", "Memory", "Scheduling", "Deadlocks"],
    bestCourse: {
      label: "Operating Systems Full Course Playlist",
      url: "https://www.youtube.com/watch?v=26QPDBe-NB8",
    },
  },
  {
    id: "computer-networks",
    title: "Computer Networks",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "45h",
    progress: 0,
    activeTopicId: "operating-systems",
    icon: "🌐",
    color: "#3DDC97",
    description:
      "OSI Model, TCP/IP Suite, DNS, HTTP/HTTPS, TCP Handshake, UDP, Routing, Subnetting, TLS 1.3, WebSockets, and Network Security.",
    tags: ["TCP/IP", "HTTP", "DNS", "TLS"],
    bestCourse: {
      label: "Computer Networks Full Course Playlist",
      url: "https://www.youtube.com/watch?v=VwN91x5i25g",
    },
  },
  {
    id: "oop",
    title: "OOP & Design Patterns",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "35h",
    progress: 0,
    activeTopicId: "python-dicts-oop",
    icon: "🧩",
    color: "#FB923C",
    description:
      "Encapsulation, Inheritance, Polymorphism, Abstraction, SOLID Principles, and Gang of Four (GoF) Design Patterns.",
    tags: ["SOLID", "GoF Patterns", "Inheritance", "Abstraction"],
    bestCourse: {
      label: "Design Patterns in Object Oriented Programming",
      url: "https://www.youtube.com/watch?v=tv-_1er1mWI",
    },
  },
  {
    id: "system-design",
    title: "System Design",
    category: "Computer Science",
    level: "Beginner",
    topicsCount: 2,
    hours: "60h",
    progress: 0,
    activeTopicId: "dsa",
    icon: "🏗️",
    color: "#E879F9",
    description:
      "Scalability, Load Balancing, Caching (Redis), Sharding, CAP Theorem, Rate Limiting, Message Queues (Kafka), and Microservices.",
    tags: ["Scalability", "Caching", "CAP Theorem", "Kafka"],
    bestCourse: {
      label: "System Design Interview by ByteByteGo (Alex Xu)",
      url: "https://www.youtube.com/watch?v=i53Gi_K3o7I",
    },
  },

  // ── Web Development & DevOps ───────────────────────────────────────────────
  {
    id: "git-github",
    title: "Git & GitHub",
    category: "Web Dev",
    level: "Beginner",
    topicsCount: 2,
    hours: "20h",
    progress: 0,
    activeTopicId: "python-basics",
    icon: "🔀",
    color: "#F87171",
    description:
      "Version Control, Branching Models (GitFlow/Trunk-based), Merging, Rebasing, Conflict Resolution, PRs, and GitHub Actions CI/CD.",
    tags: ["Branching", "PRs", "GitFlow", "CI/CD"],
    bestCourse: {
      label: "Complete Git and GitHub Tutorial with Hands-on Lab",
      url: "https://www.youtube.com/watch?v=apGV9Kg7ics",
    },
  },
  {
    id: "web-development",
    title: "Full-Stack Web Engineering",
    category: "Web Dev",
    level: "All Levels",
    topicsCount: 3,
    hours: "80h",
    progress: 60,
    activeTopicId: "react",
    icon: "🌐",
    color: "#3DDC97",
    description:
      "Client-Server Architecture, REST APIs, JSON, Authentication (JWT/OAuth), SSR/SSG, Databases, and Deployment.",
    tags: ["REST APIs", "JWT", "SSR", "Deployment"],
    bestCourse: {
      label: "The Complete Web Development Bootcamp",
      url: "https://www.youtube.com/watch?v=zJSY8tbf_ys",
    },
  },
  {
    id: "react",
    title: "React",
    category: "Web Dev",
    level: "Beginner",
    topicsCount: 2,
    hours: "50h",
    progress: 0,
    activeTopicId: "react",
    icon: "⚛️",
    color: "#38BDF8",
    description:
      "Component Architecture, Virtual DOM, Hooks (useState, useEffect, useMemo, useCallback, useRef), Context API, Custom Hooks, and React 19 Actions.",
    tags: ["Hooks", "Context", "Components", "React 19"],
    bestCourse: {
      label: "Learn React 19 — Full Course for Beginners",
      url: "https://www.youtube.com/watch?v=bMknfKXIFA8",
    },
  },
  {
    id: "nodejs",
    title: "Node.js & Express",
    category: "Web Dev",
    level: "Beginner",
    topicsCount: 2,
    hours: "55h",
    progress: 0,
    activeTopicId: "nodejs",
    icon: "🟢",
    color: "#4ADE80",
    description:
      "V8 Engine, Libuv, Asynchronous I/O, Event Emitter, Streams, Buffers, Express.js / Fastify, Middleware, and Microservices.",
    tags: ["Express", "Middleware", "Streams", "Microservices"],
    bestCourse: {
      label: "Node.js and Express.js — Full Course",
      url: "https://www.youtube.com/watch?v=Oe421EPjeBE",
    },
  },
  {
    id: "cloud",
    title: "Cloud Computing (AWS)",
    category: "Web Dev",
    level: "Beginner",
    topicsCount: 2,
    hours: "50h",
    progress: 0,
    activeTopicId: "nodejs",
    icon: "☁️",
    color: "#FBBF24",
    description:
      "Cloud Architecture, Compute (EC2, Cloud Run, Lambda), Storage (S3, Cloud Storage), Networking (VPC, Subnets, IAM), and Serverless.",
    tags: ["EC2", "Lambda", "S3", "IAM"],
    bestCourse: {
      label: "AWS Certified Cloud Practitioner Training [Full Course]",
      url: "https://www.youtube.com/watch?v=SOTamWNgDKc",
    },
  },
  {
    id: "devops",
    title: "DevOps (Docker & K8s)",
    category: "Web Dev",
    level: "Beginner",
    topicsCount: 2,
    hours: "60h",
    progress: 0,
    activeTopicId: "nodejs",
    icon: "🐳",
    color: "#60A5FA",
    description:
      "Docker Containers, Kubernetes (K8s), CI/CD Pipelines, Infrastructure as Code (Terraform), Monitoring (Prometheus/Grafana), and Linux SysAdmin.",
    tags: ["Docker", "Kubernetes", "Terraform", "CI/CD"],
    bestCourse: {
      label: "Docker and Kubernetes Tutorial for Beginners",
      url: "https://www.youtube.com/watch?v=3c-iBn73dDE",
    },
  },

  // ── AI, ML & Data Science ──────────────────────────────────────────────────
  {
    id: "ai",
    title: "Artificial Intelligence",
    category: "AI & Data",
    level: "Beginner",
    topicsCount: 2,
    hours: "50h",
    progress: 0,
    activeTopicId: "machine-learning",
    icon: "🧠",
    color: "#C084FC",
    description:
      "AI Foundations, Problem Solving, State-Space Search (A*, Minimax), Constraint Satisfaction, Knowledge Representation, and Logic Reasoning.",
    tags: ["A* Search", "Minimax", "CSP", "Logic"],
    bestCourse: {
      label: "Harvard CS50 AI Full Course Lecture Series",
      url: "https://www.youtube.com/watch?v=5NgNicANyjM",
    },
  },
  {
    id: "machine-learning",
    title: "Machine Learning",
    category: "AI & Data",
    level: "Advanced",
    topicsCount: 2,
    hours: "70h",
    progress: 20,
    activeTopicId: "machine-learning",
    icon: "🤖",
    color: "#F5A623",
    description:
      "Supervised Learning, Unsupervised Learning, Scikit-Learn, Regression, Decision Trees, Random Forests, SVMs, PCA, Clustering, and Model Evaluation.",
    tags: ["Regression", "Random Forest", "PCA", "Scikit-Learn"],
    bestCourse: {
      label: "StatQuest with Josh Starmer: ML Fundamentals",
      url: "https://www.youtube.com/watch?v=Gv9_4yMHFhI",
    },
  },
  {
    id: "deep-learning",
    title: "Deep Learning",
    category: "AI & Data",
    level: "Advanced",
    topicsCount: 2,
    hours: "80h",
    progress: 0,
    activeTopicId: "machine-learning",
    icon: "🔮",
    color: "#818CF8",
    description:
      "Neural Networks, PyTorch, Backpropagation, CNNs, RNNs/LSTMs, Transformers, Attention Mechanism, and GPU Optimization.",
    tags: ["PyTorch", "CNN", "Transformers", "Backprop"],
    bestCourse: {
      label: "Neural Networks & Backpropagation Visual Masterclass",
      url: "https://www.youtube.com/watch?v=aircAruvnKk",
    },
  },
  {
    id: "data-science",
    title: "Data Science",
    category: "AI & Data",
    level: "Beginner",
    topicsCount: 2,
    hours: "55h",
    progress: 0,
    activeTopicId: "sql",
    icon: "📊",
    color: "#34D399",
    description:
      "EDA, Pandas, NumPy, Data Cleaning, Matplotlib, Seaborn, Feature Engineering, and Statistical Inference.",
    tags: ["Pandas", "NumPy", "EDA", "Matplotlib"],
    bestCourse: {
      label: "Pandas & Data Science Course for Beginners",
      url: "https://www.youtube.com/watch?v=vmEHCJofslg",
    },
  },
  {
    id: "generative-ai",
    title: "Generative AI",
    category: "AI & Data",
    level: "Beginner",
    topicsCount: 2,
    hours: "60h",
    progress: 0,
    activeTopicId: "machine-learning",
    icon: "✨",
    color: "#F472B6",
    description:
      "LLMs, Prompt Engineering, RAG (Retrieval-Augmented Generation), LangChain, Vector Databases (Chroma/Pinecone), Embeddings, and AI Agents.",
    tags: ["LLMs", "RAG", "LangChain", "Embeddings"],
    bestCourse: {
      label: "LangChain and Vector Databases for Beginners",
      url: "https://www.youtube.com/watch?v=aywZrzNaKjs",
    },
  },
  {
    id: "cybersecurity",
    title: "Cybersecurity",
    category: "AI & Data",
    level: "Beginner",
    topicsCount: 2,
    hours: "50h",
    progress: 0,
    activeTopicId: "c-programming",
    icon: "🛡️",
    color: "#FB923C",
    description:
      "Information Security, OWASP Top 10, Cryptography (AES, RSA, Hashing), Network Penetration Testing, Threat Modeling, and Secure Coding.",
    tags: ["OWASP", "Cryptography", "Pen Testing", "Secure Code"],
    bestCourse: {
      label: "Introduction to Cybersecurity — Full Course",
      url: "https://www.youtube.com/watch?v=U_P23SqJaDc",
    },
  },
];

const CATEGORIES = ["All", "Programming", "Computer Science", "Web Dev", "AI & Data"];

export default function Courses() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewMode = searchParams.get("view") === "roadmaps" ? "roadmaps" : "catalog";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);

  function switchView(nextView) {
    setSearchParams(nextView === "roadmaps" ? { view: "roadmaps" } : {}, { replace: true });
  }

  const filtered = COURSES.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q));
    const matchesFilter = filter === "All" || c.category === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="h-screen h-[100dvh] overflow-hidden flex bg-[#080B14] text-slate-100 selection:bg-violet-500/30 font-sans">
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 h-full bg-[#080B14] relative overflow-hidden">
        <TopBar title="Courses & Learning Roadmaps" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          {/* Header & Merged View Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div>
              <h1 className="font-display font-bold text-2xl text-white">
                Courses &amp; Learning Roadmaps
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {COURSES.length} curated courses · 99+ YouTube resources · 4 domain roadmaps &amp; workspace launch
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex p-1 rounded-2xl bg-[#121829] border border-slate-800">
                <button
                  type="button"
                  onClick={() => switchView("catalog")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    viewMode === "catalog"
                      ? "bg-violet-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Course Catalog
                </button>
                <button
                  type="button"
                  onClick={() => switchView("roadmaps")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    viewMode === "roadmaps"
                      ? "bg-violet-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Learning Roadmaps
                </button>
              </div>

              {viewMode === "catalog" && (
                <div className="relative">
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="8" strokeWidth="2" />
                    <path d="m21 21-4.35-4.35" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    type="text"
                    placeholder="Search courses..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 rounded-xl bg-[#121829] border border-slate-700 text-slate-200 text-sm placeholder-slate-500 focus:outline-none focus:border-violet-500 transition-colors w-52"
                  />
                </div>
              )}
            </div>
          </div>

          {viewMode === "roadmaps" ? (
            <RoadmapTracksPanel />
          ) : (
            <>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold capitalize transition-all ${
                  filter === cat
                    ? "bg-violet-600 text-white shadow-md shadow-violet-600/30"
                    : "bg-[#121829] text-slate-400 hover:text-slate-200 border border-slate-800"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Count */}
          <p className="text-xs text-slate-500 font-mono">
            Showing <span className="text-violet-400 font-bold">{filtered.length}</span> courses
          </p>

          {/* Courses Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtered.map((course) => (
              <div
                key={course.id}
                className="rounded-3xl bg-[#121829]/95 border border-slate-800 p-6 shadow-2xl backdrop-blur-xl flex flex-col justify-between group hover:border-slate-700 transition-all duration-300"
              >
                <div>
                  {/* Header */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="text-2xl p-2.5 rounded-2xl bg-[#080B14] border border-slate-800 shadow-inner"
                        style={{ boxShadow: `0 0 12px ${course.color}22` }}
                      >
                        {course.icon}
                      </span>
                      <div>
                        <span className="text-[10px] font-mono uppercase font-bold text-slate-400">
                          {course.category} · {course.level}
                        </span>
                        <h2 className="font-display font-bold text-base text-white group-hover:text-violet-300 transition-colors leading-tight">
                          {course.title}
                        </h2>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold text-slate-400 bg-slate-900 px-2.5 py-1 rounded-full border border-slate-800 shrink-0 ml-2">
                      {course.hours}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed mb-3">
                    {course.description}
                  </p>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {course.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-[#080B14] text-slate-400 border border-slate-800"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {/* Best Course Link */}
                  <button
                    type="button"
                    onClick={() => setSelectedCourse(course)}
                    className="flex items-center gap-1.5 text-[10px] text-cyan-400 hover:text-cyan-300 font-medium transition-colors mb-3 group/link text-left"
                  >
                    <svg className="w-3 h-3 shrink-0 text-rose-400" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V9.01a8.22 8.22 0 0 0 4.84 1.56V7.12a4.85 4.85 0 0 1-1.07-.43z"/>
                    </svg>
                    <span className="truncate group-hover/link:underline">{course.bestCourse.label}</span>
                  </button>

                  {/* Progress Bar */}
                  {course.progress > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Progress</span>
                        <span className="font-mono font-bold" style={{ color: course.color }}>
                          {course.progress}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${course.progress}%`,
                            background: `linear-gradient(90deg, ${course.color}, #8B6BFF)`,
                            boxShadow: `0 0 8px ${course.color}66`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Action */}
                <div className="pt-4 mt-4 flex items-center justify-between border-t border-slate-800/60">
                  <span className="text-xs text-slate-500 font-mono">
                    {course.topicsCount} topic{course.topicsCount !== 1 ? "s" : ""}
                  </span>
                  <button
                    onClick={() => setSelectedCourse(course)}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md hover:scale-105 transition-all"
                  >
                    {course.progress > 0 ? "Continue →" : "Start Course →"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <span className="text-4xl mb-3">🔍</span>
              <p className="text-slate-400 font-medium">No courses match your search.</p>
              <button
                onClick={() => { setSearch(""); setFilter("All"); }}
                className="mt-3 text-xs text-violet-400 hover:underline"
              >
                Clear filters
              </button>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
      {selectedCourse && (
        <CourseModal
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
          onOpenWorkspace={() => {
            const target = selectedCourse.activeTopicId || selectedCourse.id;
            setSelectedCourse(null);
            navigate(`/learn/${target}`);
          }}
        />
      )}
    </div>
  );
}

function CourseModal({ course, onClose, onOpenWorkspace }) {
  const embedUrl = getYouTubeEmbedUrl(course.bestCourse.url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0d1117] border border-slate-700 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span
              className="text-3xl p-3 rounded-2xl bg-[#080B14] border border-slate-800 shadow-inner"
              style={{ boxShadow: `0 0 16px ${course.color}33` }}
            >
              {course.icon}
            </span>
            <div>
              <p className="text-[10px] font-mono uppercase font-bold text-slate-400">
                {course.category} · {course.level}
              </p>
              <h2 className="font-bold text-xl text-white leading-tight">{course.title}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{course.hours} · {course.topicsCount} topic{course.topicsCount !== 1 ? "s" : ""}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="ml-4 p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Video Player */}
          {embedUrl ? (
            <div className="space-y-2">
              <div className="rounded-2xl overflow-hidden border border-slate-800 aspect-video bg-black shadow-inner">
                <iframe
                  src={embedUrl}
                  title={course.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="truncate max-w-sm">🎬 {course.bestCourse.label}</span>
                <span className="text-emerald-400 font-mono font-medium">Ready to play</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-700 bg-[#121829] aspect-video">
              <div className="text-center p-4">
                <div className="h-14 w-14 rounded-full bg-violet-500/10 border border-violet-500/30 flex items-center justify-center mx-auto mb-2">
                  <svg viewBox="0 0 24 24" className="h-7 w-7 text-violet-400 ml-1" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                <p className="text-sm font-semibold text-slate-200">{course.title}</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{course.bestCourse.label}</p>
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <p className="text-xs font-mono uppercase font-bold text-slate-500 mb-2">About this course</p>
            <p className="text-sm text-slate-300 leading-relaxed">{course.description}</p>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-2">
            {course.tags.map((tag) => (
              <span key={tag} className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#080B14] text-slate-400 border border-slate-800">
                #{tag}
              </span>
            ))}
          </div>

          {/* Progress bar if in progress */}
          {course.progress > 0 && (
            <div className="space-y-1.5 rounded-xl bg-[#121829] border border-slate-800 p-4">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Your Progress</span>
                <span className="font-mono font-bold" style={{ color: course.color }}>{course.progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${course.progress}%`,
                    background: `linear-gradient(90deg, ${course.color}, #8B6BFF)`,
                    boxShadow: `0 0 8px ${course.color}66`,
                  }}
                />
              </div>
            </div>
          )}

          {/* CTA */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold text-center shadow-lg hover:scale-[1.02] transition-all"
            >
              {course.progress > 0 ? "Continue Learning →" : "Start Learning in Workspace →"}
            </button>
            <a
              href={course.bestCourse.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-3 rounded-xl border border-slate-700 bg-[#121829] hover:border-cyan-500/50 text-cyan-300 text-sm font-bold text-center transition-all flex items-center justify-center gap-1.5"
            >
              <span>External</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
