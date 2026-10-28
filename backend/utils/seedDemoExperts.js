import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import connectDB from '../config/db.js';
import User from '../models/user.model.js';
import ExpertProfile from '../models/ExpertProfile.models.js';
import Category from '../models/Category.models.js';
import Service from '../models/Service.models.js';
import Availability from '../models/Availability.models.js';

export const DEMO_EXPERTS_DATA = [
  {
    name: "Priya Sharma",
    email: "priya.career.demo@example.com",
    specialty: "Career Counselling",
    categoryName: "Career",
    categorySlug: "career",
    categoryDesc: "Career planning, job guidance, resume reviews, interviews and professional growth.",
    headline: "Senior Career Strategist & Tech Career Transition Coach",
    bio: "Over 9 years helping 800+ mid-career professionals transition into high-growth leadership roles with tailored career maps and salary negotiation strategy.",
    qualification: "MBA in HR & Certified Career Development Facilitator (NCDA)",
    experienceYears: 9,
    price: 499,
    duration: 30,
    rating: 4.9,
    totalReviews: 84,
    languages: ["English", "Hindi"],
    skills: ["Career Strategy", "Job Search", "Executive Coaching", "Career Transition", "Salary Negotiation"],
    serviceTitle: "1-on-1 Career Strategy & Transition Roadmapping",
    serviceDesc: "Comprehensive 30-minute career audit to define your 12-month promotion or industry transition roadmap.",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Wednesday", "Friday"],
    times: ["10:00", "11:00", "14:00", "16:00"]
  },
  {
    name: "Vikram Aditya",
    email: "vikram.dev.demo@example.com",
    specialty: "Software Development",
    categoryName: "Software Development",
    categorySlug: "software-development",
    categoryDesc: "Software engineering, cloud architecture, system design and full-stack development.",
    headline: "Staff Software Engineer & Distributed Systems Architect",
    bio: "12 years designing fault-tolerant distributed platforms. Mentors developers and engineering managers on architecture, high-throughput systems, and code quality.",
    qualification: "B.Tech in Computer Science & AWS Certified Solutions Architect Professional",
    experienceYears: 12,
    price: 999,
    duration: 45,
    rating: 5.0,
    totalReviews: 112,
    languages: ["English", "Hindi"],
    skills: ["System Design", "Node.js", "Go", "Microservices", "Cloud Architecture", "Docker & Kubernetes"],
    serviceTitle: "System Design & Software Architecture Review",
    serviceDesc: "Deep-dive 45-minute technical architecture review, scaling audit, and senior engineer interview preparation.",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80",
    days: ["Tuesday", "Thursday", "Saturday"],
    times: ["09:00", "11:00", "15:00", "18:00"]
  },
  {
    name: "Dr. Aris Thorne",
    email: "aris.aiml.demo@example.com",
    specialty: "Artificial Intelligence and Machine Learning",
    categoryName: "Artificial Intelligence and Machine Learning",
    categorySlug: "ai-and-ml",
    categoryDesc: "Machine learning, LLMs, neural networks, predictive models and AI engineering.",
    headline: "Principal AI Research Scientist & LLM Applications Specialist",
    bio: "Specializing in operationalizing LLMs, agentic workflows, and deep neural networks for enterprise production systems with 10+ years experience.",
    qualification: "Ph.D. in Computer Science (Machine Learning)",
    experienceYears: 10,
    price: 1499,
    duration: 45,
    rating: 4.9,
    totalReviews: 67,
    languages: ["English"],
    skills: ["Deep Learning", "Generative AI", "LLMOps", "PyTorch", "RAG Pipelines", "Model Fine-tuning"],
    serviceTitle: "Enterprise AI & GenAI Architecture Advisory",
    serviceDesc: "Strategic guidance on implementing LLMs, retrieval-augmented generation (RAG), and cost-effective AI inference pipelines.",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Wednesday", "Thursday"],
    times: ["14:00", "16:00", "18:00"]
  },
  {
    name: "Neha Singhal",
    email: "neha.datascience.demo@example.com",
    specialty: "Data Science",
    categoryName: "Data Science",
    categorySlug: "data-science",
    categoryDesc: "Data analysis, statistical modeling, business intelligence and machine learning pipelines.",
    headline: "Lead Data Scientist & Predictive Analytics Consultant",
    bio: "Helping analytics teams convert raw telemetric and transactional datasets into revenue-generating predictive models and executive dashboards.",
    qualification: "M.S. in Statistics & Data Analytics",
    experienceYears: 8,
    price: 799,
    duration: 45,
    rating: 4.8,
    totalReviews: 53,
    languages: ["English", "Hindi"],
    skills: ["Statistical Modeling", "Python", "Predictive Analytics", "Tableau", "A/B Testing", "SQL Optimization"],
    serviceTitle: "Data Science Strategy & Analytics Mentorship",
    serviceDesc: "Review data pipelines, A/B test methodologies, or prepare for Data Science leadership interviews.",
    avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Tuesday", "Friday"],
    times: ["11:00", "13:00", "15:00", "17:00"]
  },
  {
    name: "Rajeshwar Rao",
    email: "rajeshwar.finance.demo@example.com",
    specialty: "Finance and Investment Education",
    categoryName: "Investment",
    categorySlug: "investment",
    categoryDesc: "Financial planning, investment guidance and wealth-related advice.",
    headline: "Chartered Financial Consultant & Wealth Building Mentor",
    bio: "Demystifying complex financial instruments and equity portfolios for young professionals seeking financial independence and disciplined wealth creation.",
    qualification: "Chartered Financial Analyst (CFA) & Certified Financial Planner (CFP)",
    experienceYears: 14,
    price: 1199,
    duration: 45,
    rating: 4.9,
    totalReviews: 95,
    languages: ["English", "Hindi", "Telugu"],
    skills: ["Asset Allocation", "Index Funds", "Retirement Planning", "Risk Management", "Tax Efficiency"],
    serviceTitle: "Personal Financial Roadmap & Asset Allocation Strategy",
    serviceDesc: "Educational advisory on building resilient investment portfolios, emergency buffers, and tax-efficient retirement plans.",
    avatar: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=800&q=80",
    days: ["Tuesday", "Wednesday", "Saturday"],
    times: ["10:00", "12:00", "16:00", "18:00"]
  },
  {
    name: "Elena Rostova",
    email: "elena.bizconsult.demo@example.com",
    specialty: "Business Consulting",
    categoryName: "Business",
    categorySlug: "business",
    categoryDesc: "Business strategy, entrepreneurship and professional consulting.",
    headline: "Management Consultant & Enterprise Operations Advisor",
    bio: "Former Tier-1 strategy consultant advising SMEs and scaleups on operational restructuring, unit economics optimization, and international expansion.",
    qualification: "MBA from INSEAD",
    experienceYears: 11,
    price: 1299,
    duration: 45,
    rating: 4.8,
    totalReviews: 48,
    languages: ["English", "Russian"],
    skills: ["Process Optimization", "Revenue Operations", "Change Management", "OKRs", "Unit Economics"],
    serviceTitle: "Business Model Optimization & Scaling Advisory",
    serviceDesc: "Strategic consulting for SME founders looking to streamline operating bottlenecks and enhance gross margins.",
    avatar: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Thursday", "Friday"],
    times: ["14:00", "15:30", "17:00"]
  },
  {
    name: "Kabir Merchant",
    email: "kabir.startup.demo@example.com",
    specialty: "Entrepreneurship",
    categoryName: "Entrepreneurship",
    categorySlug: "entrepreneurship",
    categoryDesc: "Startup creation, venture fundraising, pitch decks and 0-to-1 product market fit.",
    headline: "Serial Founder, Angel Investor & 0-to-1 Scaleup Advisor",
    bio: "Founded two venture-backed SaaS startups. Mentors founders through early customer discovery, seed fundraising, and sustainable CAC-to-LTV balancing.",
    qualification: "B.S. in Electrical Engineering & Y Combinator Alum",
    experienceYears: 13,
    price: 1599,
    duration: 45,
    rating: 4.9,
    totalReviews: 76,
    languages: ["English", "Hindi"],
    skills: ["0-to-1 Product Market Fit", "Fundraising", "Pitch Decks", "Go-To-Market", "Investor Due Diligence"],
    serviceTitle: "Pitch Deck Review & Seed Fundraising Strategy",
    serviceDesc: "Roast your pitch deck, refine your investor storytelling, and develop a strategic syndicate outreach plan.",
    avatar: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=800&q=80",
    days: ["Wednesday", "Thursday", "Saturday"],
    times: ["11:00", "15:00", "17:00"]
  },
  {
    name: "Samantha Lee",
    email: "samantha.marketing.demo@example.com",
    specialty: "Digital Marketing",
    categoryName: "Digital Marketing",
    categorySlug: "digital-marketing",
    categoryDesc: "Paid acquisition, SEO, content funnels and growth marketing.",
    headline: "Growth Marketing Director & Performance Marketing Lead",
    bio: "Scaled direct-to-consumer and B2B SaaS ad spends from ₹50K to ₹50L/mo profitably with data-backed funnel experiments and compelling creative strategy.",
    qualification: "B.A. in Communications & Google Ads Professional Certified",
    experienceYears: 7,
    price: 699,
    duration: 30,
    rating: 4.7,
    totalReviews: 42,
    languages: ["English"],
    skills: ["Performance Marketing", "Meta Ads", "Google Ads", "Conversion Rate Optimization", "SEO Funnels"],
    serviceTitle: "Growth Marketing Audit & Ad Spend Optimization",
    serviceDesc: "Audit of your paid acquisition channels and landing page conversion funnels to decrease customer acquisition cost.",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Tuesday", "Thursday"],
    times: ["10:00", "12:00", "16:00"]
  },
  {
    name: "Ananya Deshmukh",
    email: "ananya.hr.demo@example.com",
    specialty: "Human Resources",
    categoryName: "Human Resources",
    categorySlug: "human-resources",
    categoryDesc: "Talent acquisition, organizational culture, people operations and workplace policies.",
    headline: "People Operations Director & Talent Acquisition Strategist",
    bio: "Advising leadership teams on building high-retention engineering and business teams, remote workplace policies, and progressive appraisal structures.",
    qualification: "Master of Human Resource Management (MHRM) & SHRM-SCP",
    experienceYears: 9,
    price: 599,
    duration: 30,
    rating: 4.8,
    totalReviews: 39,
    languages: ["English", "Hindi", "Marathi"],
    skills: ["Talent Strategy", "Compensation Benchmarking", "Culture & DEI", "Performance Reviews", "Retention"],
    serviceTitle: "People Strategy & Organizational Scaling Consultation",
    serviceDesc: "Solve hiring bottlenecks, refine compensation bands, or build performance management systems.",
    avatar: "https://images.unsplash.com/photo-1573496799652-408c2ac9fe98?auto=format&fit=crop&w=800&q=80",
    days: ["Tuesday", "Wednesday", "Friday"],
    times: ["11:00", "14:00", "16:30"]
  },
  {
    name: "Dr. Siddharth Varma",
    email: "siddharth.wellness.demo@example.com",
    specialty: "Mental Wellness Coaching",
    categoryName: "Therapy",
    categorySlug: "therapy",
    categoryDesc: "Mental wellness, counselling and personal guidance.",
    headline: "Cognitive Wellness Consultant & Executive Stress Coach",
    bio: "Clinical psychologist and certified cognitive coach guiding leaders through high-pressure burnout mitigation and sustainable peak performance habits.",
    qualification: "Psy.D. in Clinical Psychology & Certified Mindfulness Practitioner",
    experienceYears: 10,
    price: 899,
    duration: 45,
    rating: 5.0,
    totalReviews: 91,
    languages: ["English", "Hindi"],
    skills: ["Stress Management", "Mindfulness", "Burnout Recovery", "Work-Life Integration", "Cognitive Reframing"],
    serviceTitle: "Executive Burnout Prevention & Stress Mastery Session",
    serviceDesc: "Confidential session focused on identifying cognitive stressors, regulating pressure, and rebuilding daily mental clarity.",
    avatar: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Wednesday", "Saturday"],
    times: ["09:00", "11:00", "17:00", "19:00"]
  },
  {
    name: "Adv. Meera Nambiar",
    email: "meera.legal.demo@example.com",
    specialty: "Legal Consultation",
    categoryName: "Legal",
    categorySlug: "legal",
    categoryDesc: "Legal consultation and professional legal guidance.",
    headline: "Corporate Attorney & Intellectual Property Legal Counsel",
    bio: "Specialized in corporate structuring, cross-border vendor agreements, intellectual property protection, and commercial compliance for growing businesses.",
    qualification: "LL.M. in Corporate & Commercial Law",
    experienceYears: 12,
    price: 1799,
    duration: 45,
    rating: 4.9,
    totalReviews: 64,
    languages: ["English", "Malayalam", "Hindi"],
    skills: ["Contract Law", "IP & Trademarking", "Founder Agreements", "Commercial Compliance", "ESOP Pools"],
    serviceTitle: "Commercial Contracts & IP Protection Consultation",
    serviceDesc: "Review commercial contracts, co-founder shareholder pacts, or intellectual property registration strategies.",
    avatar: "https://images.unsplash.com/photo-1589578527966-fdac0f44566c?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Thursday", "Friday"],
    times: ["14:00", "16:00", "18:00"]
  },
  {
    name: "Rohan Kulkarni",
    email: "rohan.resume.demo@example.com",
    specialty: "Resume and Interview Preparation",
    categoryName: "Resume and Interview Preparation",
    categorySlug: "resume-and-interview",
    categoryDesc: "Resume reviews, ATS optimization, portfolio audits and behavioral interview prep.",
    headline: "FAANG Talent Evaluator & Interview Mastery Coach",
    bio: "Conducted over 1,200 tech and management hiring screens. Helps candidates land top-tier interviews through precision keyword tailoring and behavioral drills.",
    qualification: "B.Tech & Certified Professional Resume Writer (CPRW)",
    experienceYears: 6,
    price: 399,
    duration: 30,
    rating: 4.9,
    totalReviews: 108,
    languages: ["English", "Hindi"],
    skills: ["ATS Resume Makeovers", "STAR Behavioral Framework", "Mock Interviews", "LinkedIn Audits"],
    serviceTitle: "ATS Resume Polish & Behavioral Interview Prep",
    serviceDesc: "Line-by-line review of your resume to beat ATS filters and roleplay high-stakes behavioral interview answers.",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=800&q=80",
    days: ["Tuesday", "Wednesday", "Friday", "Saturday"],
    times: ["10:00", "12:00", "15:00", "18:00"]
  },
  {
    name: "Marcus Vance",
    email: "marcus.cybersec.demo@example.com",
    specialty: "Cybersecurity",
    categoryName: "Cybersecurity",
    categorySlug: "cybersecurity",
    categoryDesc: "Application security, penetration testing, compliance audits and infrastructure hardening.",
    headline: "Chief Information Security Consultant & Ethical Hacker (CISSP)",
    bio: "Advising enterprise technology leaders on threat intelligence, zero-trust cloud network architecture, and pre-audit readiness for SOC 2 Type II and ISO 27001.",
    qualification: "M.S. in Information Security, CISSP, CEH",
    experienceYears: 11,
    price: 1699,
    duration: 45,
    rating: 4.9,
    totalReviews: 57,
    languages: ["English"],
    skills: ["Penetration Testing", "SOC 2 Compliance", "Cloud Security", "Vulnerability Auditing", "Zero Trust"],
    serviceTitle: "Security Posture Review & SOC 2 Readiness",
    serviceDesc: "Evaluate cloud infrastructure vulnerability surface, API security models, and compliance readiness.",
    avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Thursday"],
    times: ["11:00", "14:00", "17:00"]
  },
  {
    name: "Tanya Banerjee",
    email: "tanya.studyabroad.demo@example.com",
    specialty: "Education and Study Abroad",
    categoryName: "Exams",
    categorySlug: "exams",
    categoryDesc: "Competitive exam preparation, mentoring and study strategy.",
    headline: "International Admissions Advisor & Ivy League Scholarship Mentor",
    bio: "Guided 350+ students into top US, UK, and German graduate universities with comprehensive application crafting, portfolio shaping, and scholarship positioning.",
    qualification: "M.Ed. in International Higher Education (Columbia University)",
    experienceYears: 8,
    price: 649,
    duration: 30,
    rating: 4.8,
    totalReviews: 73,
    languages: ["English", "Bengali", "Hindi"],
    skills: ["SOP Editing", "University Shortlisting", "Scholarship Guidance", "Visa Interview Prep", "GRE/GMAT Strategy"],
    serviceTitle: "Master's & Ph.D. Study Abroad Strategy Session",
    serviceDesc: "Personalized evaluation of your academic profile, country shortlisting, and SOP narrative guidance.",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80",
    days: ["Wednesday", "Friday", "Saturday"],
    times: ["10:00", "13:00", "16:00"]
  },
  {
    name: "Devika Iyer",
    email: "devika.productivity.demo@example.com",
    specialty: "Personal Productivity",
    categoryName: "Personal Productivity",
    categorySlug: "personal-productivity",
    categoryDesc: "Time management, deep work habits, executive organization and focus systems.",
    headline: "Peak Performance Coach & Executive Focus Architect",
    bio: "Certified productivity strategist helping executives and knowledge workers reclaim 15+ focus hours each week through systematic habit engineering and distraction elimination.",
    qualification: "B.Sc. in Cognitive Science & Certified Scrum Master",
    experienceYears: 7,
    price: 299,
    duration: 30,
    rating: 4.8,
    totalReviews: 89,
    languages: ["English", "Tamil", "Hindi"],
    skills: ["Time Blocking", "Deep Work Systems", "Habit Loops", "Notion / Obsidian Architecture", "Focus Routines"],
    serviceTitle: "Personal Workflow & Time Architecture Consultation",
    serviceDesc: "Restructure your calendar, implement deep work rituals, and eliminate chronic procrastination loops.",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Tuesday", "Thursday", "Saturday"],
    times: ["08:00", "10:00", "12:00", "16:00"]
  },
  // 5 NEW FICTIONAL DEMO EXPERTS OFFERING FREE CONSULTATIONS (₹0)
  {
    name: "Dr. Aarav Mehta",
    email: "aarav.health.demo@example.com",
    specialty: "Public Health and Community Medicine",
    categoryName: "Health and Wellness",
    categorySlug: "health-wellness",
    categoryDesc: "Preventive medicine, lifestyle wellness, clinical nutrition and community health.",
    headline: "Preventive Medicine Physician & Public Health Educator (Demo Expert)",
    bio: "Over 8 years dedicated to community preventive healthcare, lifestyle disease management, and public health literacy. (Demo Expert offering free community consultations).",
    qualification: "MD in Community Medicine & Certified Lifestyle Medicine Specialist",
    experienceYears: 8,
    price: 0,
    duration: 30,
    rating: 4.9,
    totalReviews: 61,
    languages: ["English", "Hindi", "Gujarati"],
    skills: ["Preventive Health", "Lifestyle Medicine", "Nutritional Counseling", "Public Health Education", "Chronic Disease Prevention"],
    serviceTitle: "Introductory Community Health & Preventive Care Consultation",
    serviceDesc: "Free 30-minute community consultation to review lifestyle risk factors, preventive health habits, and routine wellness screenings.",
    avatar: "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Wednesday", "Friday"],
    times: ["09:30", "11:30", "15:00", "17:00"]
  },
  {
    name: "Zainab Khan",
    email: "zainab.impact.demo@example.com",
    specialty: "Non-Profit Strategy and Social Impact",
    categoryName: "Social Impact",
    categorySlug: "social-impact",
    categoryDesc: "Non-profit governance, grant writing, philanthropy and social innovation.",
    headline: "Social Innovation Strategist & NGO Grant Advisor (Demo Expert)",
    bio: "10+ years supporting grassroots NGOs, philanthropic foundations, and social enterprises in grant proposal writing, theory of change design, and community impact measurement. (Demo Expert offering free advisory).",
    qualification: "M.A. in Social Entrepreneurship & Development Studies",
    experienceYears: 10,
    price: 0,
    duration: 30,
    rating: 5.0,
    totalReviews: 44,
    languages: ["English", "Urdu", "Hindi"],
    skills: ["Grant Writing", "Theory of Change", "Impact Measurement", "NGO Governance", "Fundraising Strategy"],
    serviceTitle: "Grassroots Grant Writing & Social Impact Strategy",
    serviceDesc: "Free 30-minute strategy session to review non-profit grant applications, theory of change frameworks, and stakeholder metrics.",
    avatar: "https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=800&q=80",
    days: ["Tuesday", "Thursday", "Saturday"],
    times: ["10:00", "12:00", "14:30", "16:30"]
  },
  {
    name: "Neil Bhattacharya",
    email: "neil.writing.demo@example.com",
    specialty: "Creative Writing and Self-Publishing",
    categoryName: "Creative Arts",
    categorySlug: "creative-arts",
    categoryDesc: "Manuscript editing, creative storytelling, novel writing and self-publishing.",
    headline: "Bestselling Author & Indie Publishing Mentor (Demo Expert)",
    bio: "Published author of three fiction novels and two non-fiction titles. Mentoring aspiring writers through story structure, manuscript development, and Amazon KDP self-publishing navigation. (Demo Expert offering free book audits).",
    qualification: "MFA in Creative Writing & Certified Editorial Consultant",
    experienceYears: 9,
    price: 0,
    duration: 30,
    rating: 4.8,
    totalReviews: 58,
    languages: ["English", "Bengali"],
    skills: ["Manuscript Critique", "Self-Publishing (KDP)", "Story Arc Structure", "Query Letters", "Author Branding"],
    serviceTitle: "Book Concept & Manuscript Structure Review",
    serviceDesc: "Free 30-minute introductory audit of your manuscript concept, chapter outline, or independent publishing distribution strategy.",
    avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Tuesday", "Thursday"],
    times: ["11:00", "13:00", "15:00", "17:30"]
  },
  {
    name: "Sunita Pillai",
    email: "sunita.speaking.demo@example.com",
    specialty: "Public Speaking and Communication Confidence",
    categoryName: "Public Speaking",
    categorySlug: "public-speaking",
    categoryDesc: "Keynote speech design, presentation delivery, vocal presence and executive communication.",
    headline: "TEDx Speaker Coach & Executive Communication Trainer (Demo Expert)",
    bio: "Coached 150+ executives, researchers, and early-career speakers to overcome stage anxiety, craft compelling narratives, and deliver persuasive keynote speeches. (Demo Expert offering free voice assessments).",
    qualification: "Distinguished Toastmaster (DTM) & Certified Vocal Presence Coach",
    experienceYears: 11,
    price: 0,
    duration: 30,
    rating: 4.9,
    totalReviews: 83,
    languages: ["English", "Malayalam", "Hindi"],
    skills: ["Stage Presence", "Storytelling", "Overcoming Stage Anxiety", "Vocal Modulation", "Keynote Structuring"],
    serviceTitle: "Speech Delivery & Stage Presence Diagnostic",
    serviceDesc: "Free 30-minute diagnostic session to assess vocal delivery, speech structure, and techniques for overcoming public speaking anxiety.",
    avatar: "https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?auto=format&fit=crop&w=800&q=80",
    days: ["Wednesday", "Friday", "Saturday"],
    times: ["09:00", "11:00", "14:00", "16:00"]
  },
  {
    name: "Ethan Hayes",
    email: "ethan.opensource.demo@example.com",
    specialty: "Open Source Contribution and Dev Advocacy",
    categoryName: "Open Source",
    categorySlug: "open-source",
    categoryDesc: "Open source software development, code contributions, GitHub workflow and community advocacy.",
    headline: "Open Source Maintainer & Developer Advocate (Demo Expert)",
    bio: "Maintainer of popular developer tooling libraries with 40M+ monthly downloads. Passionate about helping developers make their first meaningful open source PRs and building public tech portfolios. (Demo Expert offering free mentorship).",
    qualification: "B.S. in Computer Science & Linux Foundation Contributor",
    experienceYears: 7,
    price: 0,
    duration: 30,
    rating: 5.0,
    totalReviews: 69,
    languages: ["English"],
    skills: ["Git & GitHub Workflow", "Open Source Onboarding", "Documentation Writing", "OSS Licensing", "Developer Advocacy"],
    serviceTitle: "Open Source Portfolio & First Pull Request Mentorship",
    serviceDesc: "Free 30-minute mentorship session to review your GitHub portfolio, identify beginner-friendly open-source repositories, and structure your first pull request.",
    avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=800&q=80",
    days: ["Monday", "Wednesday", "Friday"],
    times: ["13:00", "15:00", "17:00", "19:00"]
  }
];

export async function seedDemoExperts() {
  console.log('[SEED] Starting idempotent demo expert provisioning...');
  await connectDB();

  const credentialsList = [];

  for (const item of DEMO_EXPERTS_DATA) {
    // 1. Find or create Category
    let category = await Category.findOne({ slug: item.categorySlug });
    if (!category) {
      category = new Category({
        name: item.categoryName,
        slug: item.categorySlug,
        description: item.categoryDesc,
        status: 'ACTIVE'
      });
      await category.save();
      console.log(`[SEED] Created Category: ${item.categoryName} (${item.categorySlug})`);
    }

    // 2. Generate secure dynamic demo password and find/create User
    const demoPassword = `Demo#${crypto.randomBytes(6).toString('hex')}!`;
    let user = await User.findOne({ email: item.email.toLowerCase() });
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(demoPassword, salt);

    if (user) {
      user.name = item.name;
      user.password = hashedPassword;
      user.role = 'EXPERT';
      user.avatar = item.avatar;
      user.isVerified = true;
      user.isEmailVerified = true;
      user.status = 'ACTIVE';
      user.isActive = true;
      await user.save();
      console.log(`[SEED] Updated existing Demo User: ${item.email}`);
    } else {
      user = new User({
        name: item.name,
        email: item.email.toLowerCase(),
        password: hashedPassword,
        role: 'EXPERT',
        avatar: item.avatar,
        isVerified: true,
        isEmailVerified: true,
        status: 'ACTIVE',
        isActive: true
      });
      await user.save();
      console.log(`[SEED] Created Demo User: ${item.email}`);
    }

    // 3. Find or create ExpertProfile
    let profile = await ExpertProfile.findOne({ userId: user._id });
    if (profile) {
      profile.headline = item.headline;
      profile.bio = item.bio;
      profile.expertise = item.skills;
      profile.qualification = item.qualification;
      profile.experienceYears = item.experienceYears;
      profile.languages = item.languages;
      profile.verificationStatus = 'VERIFIED';
      profile.isVerified = true;
      profile.rating = item.rating;
      profile.totalReviews = item.totalReviews;
      await profile.save();
      console.log(`[SEED] Updated ExpertProfile for: ${item.name}`);
    } else {
      profile = new ExpertProfile({
        userId: user._id,
        headline: item.headline,
        bio: item.bio,
        expertise: item.skills,
        qualification: item.qualification,
        experienceYears: item.experienceYears,
        languages: item.languages,
        verificationStatus: 'VERIFIED',
        isVerified: true,
        rating: item.rating,
        totalReviews: item.totalReviews
      });
      await profile.save();
      console.log(`[SEED] Created ExpertProfile for: ${item.name}`);
    }

    // 4. Find or create Service
    let service = await Service.findOne({ expertId: profile._id });
    if (service) {
      service.title = item.serviceTitle;
      service.description = item.serviceDesc;
      service.duration = item.duration;
      service.price = item.price;
      service.categoryId = category._id;
      service.consultationType = 'VIDEO';
      service.status = 'ACTIVE';
      await service.save();
      console.log(`[SEED] Updated Service for: ${item.name} (Price: ₹${item.price})`);
    } else {
      service = new Service({
        expertId: profile._id,
        categoryId: category._id,
        title: item.serviceTitle,
        description: item.serviceDesc,
        duration: item.duration,
        price: item.price,
        consultationType: 'VIDEO',
        status: 'ACTIVE'
      });
      await service.save();
      console.log(`[SEED] Created Service for: ${item.name} (Price: ₹${item.price})`);
    }

    // 5. Create or sync Availability slots
    for (const day of item.days) {
      for (const time of item.times) {
        let avail = await Availability.findOne({
          expertId: profile._id,
          dayOfWeek: day,
          startTime: time
        });
        if (!avail) {
          avail = new Availability({
            expertId: profile._id,
            dayOfWeek: day,
            startTime: time,
            endTime: time,
            isAvailable: true
          });
          await avail.save();
        }
      }
    }

    credentialsList.push({
      name: item.name,
      email: item.email,
      password: demoPassword,
      specialty: item.specialty,
      fee: item.price === 0 ? "Free (₹0)" : `₹${item.price}`,
      duration: `${item.duration} mins`,
      rating: item.rating,
      serviceId: service._id.toString()
    });
  }

  // 6. Write git-ignored credentials file
  const txtContent = [
    '================================================================================',
    '                  ADVISORY DEMO EXPERT CREDENTIALS (DEMO ONLY)                  ',
    '================================================================================',
    'WARNING: These credentials are strictly for development, QA, and demo testing.   ',
    'Never use these demo accounts for real-money consultations or production systems. ',
    'Generated at: ' + new Date().toISOString(),
    '================================================================================\n',
    ...credentialsList.map((c, i) => [
      `[${i + 1}] ${c.name} — ${c.specialty}`,
      `    Login Email:        ${c.email}`,
      `    Temporary Password: ${c.password}`,
      `    Consultation Fee:   ${c.fee} (${c.duration})`,
      `    Rating:             ${c.rating} / 5.0`,
      `    Service ID:         ${c.serviceId}`,
      '--------------------------------------------------------------------------------'
    ].join('\n'))
  ].join('\n');

  const txtPath = path.resolve('C:/Users/ankit/Documents/Advisory/backend/demo-expert-credentials.txt');
  fs.writeFileSync(txtPath, txtContent, 'utf8');
  console.log(`[SEED] Saved human-readable credentials to: ${txtPath}`);

  await mongoose.disconnect();
  console.log('[SEED] Demo expert seeding finished successfully! All 20 experts provisioned.');
}

if (process.argv[1] && import.meta.url.includes(path.basename(process.argv[1]))) {
  seedDemoExperts().catch((err) => {
    console.error('[SEED ERROR]:', err);
    process.exit(1);
  });
}
