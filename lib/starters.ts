// General starting points only. Rules change often: always confirm on canada.ca and alberta.ca.
export const STARTER_PATHWAYS = [
  {
    name: "Express Entry: Canadian Experience Class (CEC)",
    summary:
      "Needs 12 months (1,560 hours) of paid skilled work in Canada (TEER 0, 1, 2 or 3) in the 3 years before you apply. Language: CLB 7 for TEER 0/1 jobs, CLB 5 for TEER 2/3. Self-employment, contract work as your own business, and work done while a full-time student do not count.",
    steps: [
      "Confirm the NOC code and TEER of my current job",
      "Book and take a language test (CELPIP-General or IELTS General)",
      "Reach 1,560 qualifying hours (see Tracking page)",
      "Create my Express Entry profile",
      "Watch CEC and category-based draws",
      "Prepare documents: reference letters, police certificates, medical",
    ],
    link: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/who-can-apply/canadian-experience-class.html",
  },
  {
    name: "AAIP: Alberta Opportunity Stream",
    summary:
      "For people already working full-time in Alberta on a valid work permit (a PGWP counts) in an eligible occupation. Has job-offer, Alberta work-experience and language requirements, and a yearly cap on applications.",
    steps: [
      "Check my occupation is eligible",
      "Check the current work-experience and language rules",
      "Confirm my job offer meets the wage and full-time requirements",
      "Submit an Expression of Interest when the stream opens",
    ],
    link: "https://www.alberta.ca/aaip-alberta-opportunity-stream",
  },
  {
    name: "AAIP: Alberta Express Entry Stream (incl. Accelerated Tech Pathway)",
    summary:
      "Alberta can nominate people who are in the federal Express Entry pool. A provincial nomination adds 600 CRS points. The Accelerated Tech Pathway is for eligible tech occupations with a job offer from an Alberta tech-industry employer.",
    steps: [
      "Have an active Express Entry profile with Alberta selected",
      "Check whether my role is on the Accelerated Tech Pathway list",
      "Submit an Expression of Interest to the AAIP",
    ],
    link: "https://www.alberta.ca/aaip-alberta-express-entry-stream",
  },
  {
    name: "AAIP: Rural Renewal Stream",
    summary:
      "For people with a full-time job offer from an employer in a designated rural Alberta community, plus an endorsement from that community.",
    steps: ["List designated communities that hire my occupation", "Get a job offer and a community endorsement"],
    link: "https://www.alberta.ca/aaip-rural-renewal-stream",
  },
];

export const AGENT_EXPORT_PROMPT = `Export everything we've discussed about my Canadian PR plans as ONE JSON object, with no other text, in exactly this shape:

{
  "roles": [{ "title": "Job title", "noc": "5-digit NOC code", "teer": "0-5", "notes": "why it counts toward PR" }],
  "pathways": [{ "name": "Pathway name", "status": "Researching | Eligible | Preparing | Submitted | Not eligible", "summary": "key requirements for me", "steps": ["next step", "next step"], "link": "official https link" }],
  "keyDates": [{ "label": "e.g. PGWP expiry", "date": "YYYY-MM-DD" }],
  "notes": [{ "title": "Short title", "body": "Anything else important" }]
}

Context: I hold a PGWP, graduated from Bow Valley College, and live in Alberta.`;
