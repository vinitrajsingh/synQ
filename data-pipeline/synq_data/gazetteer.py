"""Dictionaries of colleges, companies, skills and cities, with aliases.

Matching against a fixed list is deterministic: a fact is only ever extracted if its
name literally appears in the source text, so nothing can be invented. An optional
LLM pass (llm.py) can add facts, but they are checked against the text the same way.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# --------------------------------------------------------------------------- colleges
_IITS = {  # city: extra aliases
    "Bombay": ["IITB", "IIT-B", "IIT Mumbai"], "Delhi": ["IITD", "IIT-D"],
    "Madras": ["IITM", "IIT-M", "IIT Chennai"], "Kanpur": ["IITK", "IIT-K"],
    "Kharagpur": ["IIT KGP", "IITKGP", "IIT-KGP"], "Roorkee": ["IITR", "IIT-R"],
    "Guwahati": ["IITG", "IIT-G"], "Hyderabad": ["IITH", "IIT-H"],
    "BHU": ["IIT Varanasi", "IIT (BHU)", "IIT-BHU"], "Indore": [], "Gandhinagar": ["IITGN"],
    "Ropar": ["IIT Ropar"], "Patna": [], "Bhubaneswar": [], "Jodhpur": [], "Mandi": [],
    "Dhanbad": ["IIT (ISM) Dhanbad", "ISM Dhanbad", "IIT ISM"], "Tirupati": [], "Palakkad": [],
    "Jammu": [], "Dharwad": [], "Bhilai": [], "Goa": [],
}
_IIMS = {
    "Ahmedabad": ["IIMA", "IIM-A"], "Bangalore": ["IIMB", "IIM-B", "IIM Bengaluru"],
    "Calcutta": ["IIMC", "IIM-C", "IIM Kolkata"], "Lucknow": ["IIML", "IIM-L"],
    "Kozhikode": ["IIMK", "IIM-K"], "Indore": ["IIM-I"], "Shillong": [], "Udaipur": [],
    "Tiruchirappalli": ["IIM Trichy"], "Raipur": [], "Rohtak": [], "Ranchi": [], "Kashipur": [],
    "Nagpur": [], "Visakhapatnam": ["IIM Vizag"], "Amritsar": [], "Bodh Gaya": [], "Sambalpur": [],
    "Sirmaur": [], "Jammu": [], "Mumbai": [],
}
_NITS = {
    "Tiruchirappalli": ["NIT Trichy", "NITT", "REC Trichy"], "Surathkal": ["NITK", "NIT Karnataka"],
    "Warangal": ["NITW"], "Calicut": ["NITC"], "Rourkela": ["NITR"],
    "Allahabad": ["MNNIT", "MNNIT Allahabad", "Motilal Nehru National Institute of Technology"],
    "Jaipur": ["MNIT", "MNIT Jaipur", "Malaviya National Institute of Technology"],
    "Nagpur": ["VNIT", "Visvesvaraya National Institute of Technology"], "Kurukshetra": [],
    "Durgapur": [], "Jamshedpur": [], "Silchar": [], "Hamirpur": [],
    "Bhopal": ["MANIT", "Maulana Azad National Institute of Technology"],
    "Surat": ["SVNIT", "Sardar Vallabhbhai National Institute of Technology"], "Patna": [],
    "Raipur": [], "Delhi": [], "Goa": [], "Agartala": [], "Jalandhar": [], "Srinagar": [],
}

_OTHER_COLLEGES = [  # (canonical, family, aliases)
    ("BITS Pilani", "BITS", ["BITS Pilani", "BITS-Pilani", "BITS Goa", "BITS Hyderabad",
                             "Birla Institute of Technology and Science", "BITS"]),
    ("IIIT Hyderabad", "IIIT", ["IIIT Hyderabad", "IIIT-H", "IIITH", "International Institute of Information Technology, Hyderabad"]),
    ("IIIT Delhi", "IIIT", ["IIIT Delhi", "IIIT-D", "IIITD", "Indraprastha Institute of Information Technology"]),
    ("IIIT Bangalore", "IIIT", ["IIIT Bangalore", "IIIT-B", "IIITB"]),
    ("IIIT Allahabad", "IIIT", ["IIIT Allahabad", "IIITA"]),
    ("IISc Bangalore", "Other India", ["IISc", "Indian Institute of Science"]),
    ("ISI Kolkata", "Other India", ["Indian Statistical Institute", "ISI Kolkata"]),
    ("ISB", "Other India", ["Indian School of Business", "ISB"]),
    ("XLRI", "Other India", ["XLRI"]),
    ("FMS Delhi", "Other India", ["Faculty of Management Studies", "FMS Delhi"]),
    ("SRCC", "Other India", ["Shri Ram College of Commerce", "SRCC"]),
    ("St. Stephen's College", "Other India", ["St. Stephen's College", "St Stephens College", "St. Stephen’s College"]),
    ("Delhi University", "Other India", ["Delhi University", "University of Delhi"]),
    ("DTU", "Other India", ["Delhi Technological University", "DTU", "Delhi College of Engineering", "DCE"]),
    ("NSUT", "Other India", ["Netaji Subhas University of Technology", "NSUT", "NSIT", "Netaji Subhas Institute of Technology"]),
    ("VIT Vellore", "Other India", ["Vellore Institute of Technology", "VIT Vellore", "VIT University"]),
    ("Manipal Institute of Technology", "Other India", ["Manipal Institute of Technology", "Manipal University", "MAHE"]),
    ("SRM University", "Other India", ["SRM University", "SRM Institute of Science and Technology", "SRMIST"]),
    ("Anna University", "Other India", ["Anna University", "College of Engineering Guindy", "CEG"]),
    ("Jadavpur University", "Other India", ["Jadavpur University"]),
    ("COEP Pune", "Other India", ["College of Engineering Pune", "COEP"]),
    ("VJTI Mumbai", "Other India", ["VJTI", "Veermata Jijabai Technological Institute"]),
    ("Plaksha University", "Other India", ["Plaksha University", "Plaksha"]),
    ("Ashoka University", "Other India", ["Ashoka University"]),
    ("Thapar Institute", "Other India", ["Thapar Institute", "Thapar University", "TIET"]),
    ("PEC Chandigarh", "Other India", ["Punjab Engineering College", "PEC Chandigarh"]),
    ("IIEST Shibpur", "Other India", ["IIEST", "Bengal Engineering and Science University"]),
    ("Mumbai University", "Other India", ["University of Mumbai", "Mumbai University"]),
    ("Pune University", "Other India", ["Savitribai Phule Pune University", "University of Pune", "Pune University"]),
    ("Christ University", "Other India", ["Christ University"]),
    ("NIFT", "Other India", ["NIFT", "National Institute of Fashion Technology"]),
    ("NID", "Other India", ["National Institute of Design"]),
    ("NLSIU Bangalore", "Other India", ["National Law School of India University", "NLSIU"]),
    ("RV College of Engineering", "Other India", ["RV College of Engineering", "RVCE"]),
    ("PES University", "Other India", ["PES University", "PESIT"]),
    ("Amity University", "Other India", ["Amity University"]),
    ("Stanford", "Global", ["Stanford University", "Stanford", "Stanford GSB"]),
    ("MIT", "Global", ["Massachusetts Institute of Technology", "MIT Sloan", "MIT"]),
    ("Harvard", "Global", ["Harvard University", "Harvard Business School", "Harvard", "HBS"]),
    ("Wharton", "Global", ["Wharton", "University of Pennsylvania", "UPenn"]),
    ("UC Berkeley", "Global", ["UC Berkeley", "University of California, Berkeley", "Berkeley"]),
    ("Carnegie Mellon", "Global", ["Carnegie Mellon University", "Carnegie Mellon", "CMU"]),
    ("Georgia Tech", "Global", ["Georgia Tech", "Georgia Institute of Technology"]),
    ("Columbia", "Global", ["Columbia University", "Columbia Business School"]),
    ("Cornell", "Global", ["Cornell University", "Cornell"]),
    ("UIUC", "Global", ["University of Illinois", "UIUC"]),
    ("University of Michigan", "Global", ["University of Michigan"]),
    ("Oxford", "Global", ["University of Oxford", "Oxford University"]),
    ("Cambridge", "Global", ["University of Cambridge", "Cambridge University"]),
    ("INSEAD", "Global", ["INSEAD"]),
    ("LSE", "Global", ["London School of Economics", "LSE"]),
    ("NUS", "Global", ["National University of Singapore", "NUS"]),
    ("University of Waterloo", "Global", ["University of Waterloo"]),
    ("Princeton", "Global", ["Princeton University"]),
    ("Yale", "Global", ["Yale University"]),
    ("UCLA", "Global", ["UCLA"]),
    ("USC", "Global", ["University of Southern California"]),
    ("Purdue", "Global", ["Purdue University"]),
    ("UT Austin", "Global", ["UT Austin", "University of Texas at Austin"]),
    ("KAIST", "Global", ["KAIST"]),
]


def _college_entries():
    out = []
    for city, extra in _IITS.items():
        canon = "IIT BHU" if city == "BHU" else f"IIT {city}"
        aliases = [canon, f"Indian Institute of Technology {city}", f"Indian Institute of Technology, {city}",
                   f"Indian Institute of Technology ({city})", *extra]
        out.append((canon, "IIT", aliases))
    for city, extra in _IIMS.items():
        canon = f"IIM {city}"
        aliases = [canon, f"Indian Institute of Management {city}", f"Indian Institute of Management, {city}", *extra]
        out.append((canon, "IIM", aliases))
    for city, extra in _NITS.items():
        canon = f"NIT {city}"
        aliases = [canon, f"National Institute of Technology {city}", f"National Institute of Technology, {city}", *extra]
        out.append((canon, "NIT", aliases))
    out.extend(_OTHER_COLLEGES)
    return out


# --------------------------------------------------------------------------- companies
_COMPANIES = [
    # big tech / global
    ("Google", "Big Tech", ["Google", "Alphabet", "DeepMind", "Google DeepMind"]),
    ("Microsoft", "Big Tech", ["Microsoft"]), ("Amazon", "Big Tech", ["Amazon", "AWS"]),
    ("Meta", "Big Tech", ["Meta", "Facebook"]), ("Apple", "Big Tech", ["Apple"]),
    ("Netflix", "Big Tech", ["Netflix"]), ("Uber", "Big Tech", ["Uber"]),
    ("LinkedIn", "Big Tech", ["LinkedIn"]), ("Twitter", "Big Tech", ["Twitter"]),
    ("Adobe", "Big Tech", ["Adobe"]), ("Salesforce", "Big Tech", ["Salesforce"]),
    ("Oracle", "Big Tech", ["Oracle"]), ("IBM", "Big Tech", ["IBM"]), ("Intel", "Big Tech", ["Intel"]),
    ("Nvidia", "Big Tech", ["Nvidia", "NVIDIA"]), ("Qualcomm", "Big Tech", ["Qualcomm"]),
    ("Samsung", "Big Tech", ["Samsung"]), ("Walmart", "Big Tech", ["Walmart", "Walmart Labs"]),
    ("Atlassian", "Big Tech", ["Atlassian"]), ("Stripe", "Big Tech", ["Stripe"]),
    ("OpenAI", "Big Tech", ["OpenAI"]), ("Tesla", "Big Tech", ["Tesla"]), ("SpaceX", "Big Tech", ["SpaceX"]),
    ("Goldman Sachs", "Finance", ["Goldman Sachs"]), ("Morgan Stanley", "Finance", ["Morgan Stanley"]),
    ("JP Morgan", "Finance", ["JP Morgan", "J.P. Morgan", "JPMorgan"]), ("Tower Research", "Finance", ["Tower Research"]),
    ("McKinsey", "Consulting", ["McKinsey"]), ("BCG", "Consulting", ["Boston Consulting Group", "BCG"]),
    ("Bain", "Consulting", ["Bain & Company", "Bain and Company"]), ("Deloitte", "Consulting", ["Deloitte"]),
    ("EY", "Consulting", ["Ernst & Young"]), ("KPMG", "Consulting", ["KPMG"]), ("PwC", "Consulting", ["PwC", "PricewaterhouseCoopers"]),
    ("Accenture", "IT Services", ["Accenture"]), ("Infosys", "IT Services", ["Infosys"]), ("TCS", "IT Services", ["Tata Consultancy Services", "TCS"]),
    ("Wipro", "IT Services", ["Wipro"]), ("HCL", "IT Services", ["HCLTech", "HCL Technologies"]),
    ("ISRO", "Government", ["ISRO"]), ("DRDO", "Government", ["DRDO"]),
    # Indian startups / unicorns
    ("Flipkart", "Indian Startup", ["Flipkart"]), ("Myntra", "Indian Startup", ["Myntra"]),
    ("Swiggy", "Indian Startup", ["Swiggy"]), ("Zomato", "Indian Startup", ["Zomato"]),
    ("Ola", "Indian Startup", ["Ola Cabs", "Ola Electric", "Krutrim"]), ("Paytm", "Indian Startup", ["Paytm"]),
    ("PhonePe", "Indian Startup", ["PhonePe"]), ("Razorpay", "Indian Startup", ["Razorpay"]),
    ("CRED", "Indian Startup", ["CRED"]), ("Zerodha", "Indian Startup", ["Zerodha"]), ("Groww", "Indian Startup", ["Groww"]),
    ("Meesho", "Indian Startup", ["Meesho"]), ("Dunzo", "Indian Startup", ["Dunzo"]),
    ("Unacademy", "Indian Startup", ["Unacademy"]), ("BYJU'S", "Indian Startup", ["BYJU'S", "Byju's", "BYJUS"]),
    ("upGrad", "Indian Startup", ["upGrad"]), ("Freshworks", "Indian Startup", ["Freshworks", "Freshdesk"]),
    ("Zoho", "Indian Startup", ["Zoho"]), ("InMobi", "Indian Startup", ["InMobi"]), ("OYO", "Indian Startup", ["OYO", "Oyo Rooms"]),
    ("MakeMyTrip", "Indian Startup", ["MakeMyTrip"]), ("Nykaa", "Indian Startup", ["Nykaa"]),
    ("Lenskart", "Indian Startup", ["Lenskart"]), ("Delhivery", "Indian Startup", ["Delhivery"]),
    ("ShareChat", "Indian Startup", ["ShareChat"]), ("Dream11", "Indian Startup", ["Dream11", "Dream Sports"]),
    ("Udaan", "Indian Startup", ["Udaan"]), ("Zepto", "Indian Startup", ["Zepto"]),
    ("Blinkit", "Indian Startup", ["Blinkit", "Grofers"]), ("BigBasket", "Indian Startup", ["BigBasket"]),
    ("Practo", "Indian Startup", ["Practo"]), ("PolicyBazaar", "Indian Startup", ["PolicyBazaar", "Policybazaar"]),
    ("Cars24", "Indian Startup", ["Cars24"]), ("Spinny", "Indian Startup", ["Spinny"]),
    ("Urban Company", "Indian Startup", ["Urban Company", "UrbanClap"]), ("Chargebee", "Indian Startup", ["Chargebee"]),
    ("Postman", "Indian Startup", ["Postman"]), ("BrowserStack", "Indian Startup", ["BrowserStack"]),
    ("Hasura", "Indian Startup", ["Hasura"]), ("Sprinklr", "Indian Startup", ["Sprinklr"]),
    ("Directi", "Indian Startup", ["Directi"]), ("Media.net", "Indian Startup", ["Media.net"]),
    ("Juspay", "Indian Startup", ["Juspay"]), ("Rapido", "Indian Startup", ["Rapido"]),
    ("Jupiter", "Indian Startup", ["Jupiter Money"]),
    ("Ather Energy", "Indian Startup", ["Ather Energy", "Ather"]), ("Licious", "Indian Startup", ["Licious"]),
    ("Innovaccer", "Indian Startup", ["Innovaccer"]), ("Druva", "Indian Startup", ["Druva"]),
    ("Darwinbox", "Indian Startup", ["Darwinbox"]), ("Physics Wallah", "Indian Startup", ["Physics Wallah", "PhysicsWallah"]),
    ("Glean", "Big Tech", ["Glean"]), ("Rubrik", "Big Tech", ["Rubrik"]),
    # investors (useful "shared network" signal)
    ("Sequoia / Peak XV", "Investor", ["Sequoia India", "Peak XV"]), ("Accel", "Investor", ["Accel"]),
    ("Blume Ventures", "Investor", ["Blume Ventures"]), ("Lightspeed", "Investor", ["Lightspeed"]),
    ("Elevation Capital", "Investor", ["Elevation Capital"]), ("Kalaari Capital", "Investor", ["Kalaari"]),
]

# --------------------------------------------------------------------------- skills / sectors
_SKILLS = [
    ("Python", "skill", ["Python"]), ("JavaScript", "skill", ["JavaScript", "JS"]), ("TypeScript", "skill", ["TypeScript"]),
    ("React", "skill", ["React", "React.js", "ReactJS", "Next.js", "NextJS"]), ("Node.js", "skill", ["Node.js", "NodeJS", "Node"]),
    ("Go", "skill", ["Golang"]), ("Rust", "skill", ["Rust"]), ("Java", "skill", ["Java", "Spring Boot"]),
    ("C++", "skill", ["C++"]), ("Kotlin", "skill", ["Kotlin", "Android"]), ("Swift", "skill", ["Swift", "iOS"]),
    ("Flutter", "skill", ["Flutter", "React Native"]), ("SQL", "skill", ["SQL", "PostgreSQL", "Postgres", "MySQL"]),
    ("Machine Learning", "skill", ["Machine Learning", "ML", "Deep Learning", "PyTorch", "TensorFlow", "scikit-learn"]),
    ("LLMs / GenAI", "skill", ["LLM", "LLMs", "GenAI", "Generative AI", "RAG", "AI agents", "agentic", "LangChain", "transformers"]),
    ("NLP", "skill", ["NLP", "Natural Language Processing"]), ("Computer Vision", "skill", ["Computer Vision", "OpenCV"]),
    ("Data Science", "skill", ["Data Science", "Data Analysis", "Analytics", "Pandas"]),
    ("Cloud / DevOps", "skill", ["AWS", "GCP", "Azure", "Kubernetes", "Docker", "DevOps", "Terraform"]),
    ("Distributed Systems", "skill", ["Distributed Systems", "Microservices", "Kafka", "Backend"]),
    ("Blockchain", "skill", ["Blockchain", "Web3", "Solidity", "crypto"]), ("Security", "skill", ["Cybersecurity", "Security"]),
    ("Robotics", "skill", ["Robotics", "ROS", "robot"]), ("Embedded / Hardware", "skill", ["Embedded", "IoT", "Hardware", "FPGA", "PCB"]),
    ("Product Management", "skill", ["Product Management", "Product Manager", "PM"]), ("Design", "skill", ["UI/UX", "UX", "Figma", "Product Design"]),
    ("Growth / Marketing", "skill", ["Growth Marketing", "Marketing", "SEO"]), ("Sales / BD", "skill", ["Sales", "Business Development"]),
    ("Finance", "skill", ["Finance", "Financial Modelling", "Financial Modeling", "Investment Banking", "Valuation"]),
    ("Operations", "skill", ["Operations", "Supply Chain"]),
    ("Fintech", "sector", ["Fintech", "payments", "lending", "banking", "UPI", "insurance", "wealth"]),
    ("Healthtech", "sector", ["Healthtech", "healthcare", "health", "clinical", "hospital", "medical"]),
    ("Edtech", "sector", ["Edtech", "edtech platform", "upskilling", "test prep", "online learning", "learning platform"]),
    ("SaaS / B2B", "sector", ["SaaS", "B2B", "enterprise"]), ("AI", "sector", ["AI", "artificial intelligence"]),
    ("E-commerce / D2C", "sector", ["e-commerce", "ecommerce", "D2C", "retail", "commerce"]),
    ("Logistics", "sector", ["logistics", "shipping", "freight", "supply chain"]),
    ("Climate / Energy", "sector", ["climate", "EV", "electric vehicle", "solar", "energy"]),
    ("Developer Tools", "sector", ["developer tools", "devtools", "API", "open source", "infrastructure"]),
    ("Legal", "sector", ["legal", "legaltech", "courts", "law"]), ("Agritech", "sector", ["agritech", "agriculture", "farmers"]),
    ("Gaming", "sector", ["gaming", "games"]), ("Real Estate", "sector", ["real estate", "proptech", "construction"]),
    ("HR / Hiring", "sector", ["HR", "hiring", "recruiting", "payroll"]),
]

CITY_ALIASES = {
    "bengaluru": "Bengaluru", "bangalore": "Bengaluru", "mumbai": "Mumbai", "bombay": "Mumbai",
    "delhi": "Delhi", "new delhi": "Delhi", "gurugram": "Gurugram", "gurgaon": "Gurugram", "noida": "Noida",
    "hyderabad": "Hyderabad", "chennai": "Chennai", "madras": "Chennai", "pune": "Pune", "kolkata": "Kolkata",
    "calcutta": "Kolkata", "ahmedabad": "Ahmedabad", "jaipur": "Jaipur", "chandigarh": "Chandigarh",
    "kochi": "Kochi", "cochin": "Kochi", "indore": "Indore", "lucknow": "Lucknow", "bhopal": "Bhopal",
    "coimbatore": "Coimbatore", "thiruvananthapuram": "Thiruvananthapuram", "trivandrum": "Thiruvananthapuram",
    "surat": "Surat", "patna": "Patna", "bhubaneswar": "Bhubaneswar", "nagpur": "Nagpur", "goa": "Goa",
    "mysuru": "Mysuru", "mysore": "Mysuru", "vadodara": "Vadodara", "kanpur": "Kanpur", "dehradun": "Dehradun",
    "guwahati": "Guwahati", "ranchi": "Ranchi", "visakhapatnam": "Visakhapatnam",
}


def normalize_city(text: str | None) -> str | None:
    if not text:
        return None
    first = re.split(r"[,;/]", text)[0].strip().lower()
    return CITY_ALIASES.get(first) or (first.title() if first else None)


# --------------------------------------------------------------------------- matcher
@dataclass
class Gazetteer:
    entries: list = field(default_factory=list)  # (canonical, group, compiled regex)

    def add(self, canonical: str, group: str, aliases, case_sensitive: bool | None = None):
        for alias in dict.fromkeys(aliases):
            esc = re.escape(alias).replace(r"\ ", r"[\s\-]+")
            cs = case_sensitive if case_sensitive is not None else (alias.isupper() or len(alias) <= 4)
            pat = re.compile(r"(?<![A-Za-z0-9])" + esc + r"(?![A-Za-z0-9])", 0 if cs else re.I)
            self.entries.append((canonical, group, pat, len(alias)))

    def find(self, text: str):
        """Longest non-overlapping matches. Returns [(canonical, group, start, end)]."""
        hits = []
        for canon, group, pat, n in self.entries:
            for m in pat.finditer(text):
                hits.append((m.end() - m.start(), m.start(), m.end(), canon, group))
        hits.sort(key=lambda h: (-h[0], h[1]))
        taken, out = [], []
        for _, s, e, canon, group in hits:
            if any(s < te and e > ts for ts, te in taken):
                continue
            taken.append((s, e))
            out.append((canon, group, s, e))
        return sorted(out, key=lambda h: h[2])


COLLEGES = Gazetteer()
for _c, _g, _a in _college_entries():
    COLLEGES.add(_c, _g, _a)

COMPANIES = Gazetteer()
for _c, _g, _a in _COMPANIES:
    COMPANIES.add(_c, _g, _a, case_sensitive=True)

SKILLS = Gazetteer()
for _c, _g, _a in _SKILLS:
    SKILLS.add(_c, _g, _a)


def add_dynamic_companies(names):
    """Add the startups in our own database, so 'previously at WareIQ' is recognised.
    Short or dictionary-like names ('Clear', 'Result') are skipped to avoid false hits."""
    for name in names:
        if not name:
            continue
        distinctive = (len(name) >= 7 or any(ch.isdigit() for ch in name)
                       or any(ch.isupper() for ch in name[1:]) or not name.isalpha())
        if distinctive and len(name) >= 4:
            COMPANIES.add(name, "Startup (our DB)", [name], case_sensitive=True)


def college_family(canonical: str) -> str | None:
    for canon, group, _, _ in COLLEGES.entries:
        if canon == canonical:
            return group
    return None
