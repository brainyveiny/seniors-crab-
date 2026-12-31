import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { VISION_DARK, VISION_LIGHT } from "./vision-images";
import "./seniors-auth-theme.css";
import "./seniors-discover.css";

/**
 * Discover Seniors — restored 17B V3 (Timetable Grid), matching the
 * approved PDF: centred section intros, two-panel comparison, vision
 * illustration, role visuals, connected cycle, devices, closing, footer.
 * Static; no animation. All records shown are illustrative.
 */

function Intro({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="sd-intro">
      <p className="sd-eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p className="sd-intro-text">{text}</p>
    </div>
  );
}

const COMPARE: [string, string][] = [
  ["A student misses a class, and it can be difficult to catch up.", "Lesson materials shared by the teacher stay available to catch up from."],
  ["A doubt comes up during homework, long after the class has ended.", "The student can return to the relevant chapter, notes and examples."],
  ["Notes, homework and notices are spread across notebooks and messages.", "Schoolwork is organised by subject, class and chapter, in one place."],
  ["Parents hear how their child is doing only when results come home.", "Attendance, work, feedback and published results can be followed through the term."],
  ["A teacher prepares the same materials again for a new academic year.", "Teaching resources are organised once, then reused and refined each year."],
];

const ROLES = [
  {
    eyebrow: "Students",
    title: "Your classroom. Wherever you learn.",
    text: "Revisit what your teachers taught, prepare for tomorrow’s classes, complete assignments and understand where you need more practice.",
    benefits: [
      "Revisit lessons and chapter-wise study materials at your own pace.",
      "Keep track of homework, quizzes, tests and feedback.",
      "Know what you have understood and what needs revision.",
      "Discover learning opportunities beyond the textbook through school activities and relevant educational updates.",
    ],
  },
  {
    eyebrow: "Teachers",
    title: "Your teaching, beyond the classroom.",
    text: "Extend your classroom teaching beyond school hours. Organise the materials you prepare, share them with your students and follow their learning through assignments, assessments and feedback.",
    benefits: [
      "Create and organise chapter-wise notes, worksheets and lesson resources for reuse.",
      "Give students a clear reference when they revise or miss a class.",
      "Review submitted work, correct it digitally and provide meaningful feedback alongside handwritten classwork.",
      "Understand which students or topics need further attention from available assessment records.",
    ],
  },
  {
    eyebrow: "Parents",
    title: "Stay connected to your child’s school journey.",
    text: "Follow the work your child is doing at school, see the progress shared by teachers and understand where they may need encouragement or support.",
    benefits: [
      "View school-published homework, attendance, results and feedback.",
      "Understand upcoming academic responsibilities and areas requiring attention.",
      "Follow your child’s progress over time, beyond a single report card.",
      "Make parent-teacher discussions more informed.",
    ],
  },
  {
    eyebrow: "Schools",
    title: "A digital academic workspace for your school.",
    text: "Give your school a structured way to organise teaching, learning and academic records, while retaining control over how education is delivered.",
    benefits: [
      "Manage classes, subjects, timetables and role-based access.",
      "Organise school-specific academic materials and teaching plans.",
      "Review available attendance, assessment results and class progress.",
      "Connect teachers, students and parents through a common school-aligned environment.",
    ],
  },
];

const SUBJECT_CLASS: Record<string, string> = {
  Science: "sci", Maths: "math", English: "eng", "Social Sc.": "sst", Hindi: "hin", Computer: "comp",
};
const SUBJECT_SHORT: Record<string, string> = {
  Science: "Sci.", English: "Eng.", "Social Sc.": "SST", Computer: "Comp.",
};
const TIMETABLE: [string, string[]][] = [
  ["8:00", ["Science", "Maths", "English", "Social Sc.", "Hindi"]],
  ["8:45", ["Maths", "Science", "Hindi", "English", "Social Sc."]],
  ["9:30", ["English", "Social Sc.", "Maths", "Science", "Computer"]],
  ["10:30", ["Social Sc.", "English", "Science", "Maths", "Hindi"]],
  ["11:15", ["Hindi", "Maths", "Social Sc.", "Computer", "English"]],
  ["12:40", ["Science", "Computer", "English", "Hindi", "Maths"]],
  ["1:25", ["Maths", "Hindi", "Science", "Social Sc.", "English"]],
  ["2:10", ["Computer", "Social Sc.", "Hindi", "Maths", "Science"]],
];

function TimetableRows({ rows }: { rows: [string, string[]][] }) {
  return (
    <>
      {rows.map(([t, row]) => (
        <tr key={t}>
          <th className="sd-tt-time">{t}</th>
          {row.map((c, i) => (
            <td key={i} className={`${SUBJECT_CLASS[c]}${i === 2 ? " today" : ""}`}>
              <span className="full">{c}</span>
              <span className="short">{SUBJECT_SHORT[c] ?? c}</span>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function StudentVisual() {
  return (
    <div className="sd-visual-wrap">
      <div className="sd-tt-wrap">
        <div className="sd-card sd-tt-card">
          <div className="sd-card-head"><b>Class X-A · Weekly timetable</b><span>CBSE · Mon–Fri</span></div>
          <table className="sd-tt" aria-label="Class X-A weekly timetable">
            <thead><tr><th className="sd-tt-time">Time</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th></tr></thead>
            <tbody>
              <tr><td className="brk" colSpan={6}>Assembly · 7:45–8:00</td></tr>
              <TimetableRows rows={TIMETABLE.slice(0, 3)} />
              <tr><td className="brk" colSpan={6}>Short break · 10:15–10:30</td></tr>
              <TimetableRows rows={TIMETABLE.slice(3, 5)} />
              <tr><td className="brk" colSpan={6}>Lunch break · 12:00–12:40</td></tr>
              <TimetableRows rows={TIMETABLE.slice(5)} />
            </tbody>
          </table>
          <p className="sd-tt-legend">Sci. Science · Eng. English · SST Social Science · Comp. Computer</p>
        </div>
        <div className="sd-tt-rail">
          <div className="sd-card sd-preview">
            <span className="sd-label">Continuing lesson · Today 10:30</span>
            <h5>Science — Light: Reflection and Refraction</h5>
            <p>Concave mirror diagrams from class, with the sign convention your teacher emphasised.</p>
            <div className="sd-progress" aria-hidden="true"><i /></div>
          </div>
          <div className="sd-card sd-preview">
            <span className="sd-label">Homework</span>
            <h5>Mathematics — Quadratic Equations</h5>
            <p>Exercise 4.2, questions 1–6. Show each step of factorisation.</p>
            <span className="sd-due">Due tomorrow</span>
          </div>
          <div className="sd-card sd-preview">
            <span className="sd-label">Coming up</span>
            <h5>English — A Letter to God</h5>
            <p>Read the chapter before Thursday’s class; questions follow in Seniors.</p>
          </div>
        </div>
      </div>
      <p className="sd-cap">Student workspace · Class X-A, Wednesday highlighted — illustrative timetable and records</p>
    </div>
  );
}

function TeacherVisual() {
  const steps: [string, string][] = [
    ["Material organised once", "Chapter notes, worksheet and diagram sheet filed under Light – Reflection and Refraction, ready to reuse next year."],
    ["Assignment set in class", "Mirror and lens numericals shared with Class X-A, due tomorrow."],
    ["Handwritten work submitted", "Students submit their written solutions, ready for the teacher to review."],
    ["Corrected with feedback", "Marks and comments returned on the worksheet itself, beside the student’s own writing."],
    ["Topics that need attention", "Quiz and worksheet records show the sign convention needs one more class."],
  ];
  return (
    <div className="sd-visual-wrap">
      <div className="sd-teach-wrap">
        <div className="sd-worksheet">
          <div className="sd-marks" aria-label="Scored 8 out of 10">8/10</div>
          <div className="sd-ws-head"><b>Class X-A · Science worksheet</b><span>Light – Reflection and Refraction</span></div>
          <p className="sd-ws-q">
            <b>Q1.</b> An object is placed 20 cm in front of a concave mirror of focal length 15 cm. Find the image distance.<br />
            <span className="sd-ws-ans">u = −20 cm, f = −15 cm; 1/v = 1/f − 1/u = −1/15 + 1/20 = −1/60, so v = −60 cm — real, inverted, magnified</span> <span className="sd-ws-tick">✓</span><br />
            <b>Q2.</b> State the sign convention for distances measured against the incident light.<br />
            <span className="sd-ws-ans">They are taken as </span><span className="sd-ws-fix">positive → negative</span><br />
            <b>Q3.</b> Draw the ray diagram for an object beyond C.<br />
            <span className="sd-ws-ans">Diagram drawn; image between F and C — real, inverted, diminished</span> <span className="sd-ws-tick">✓</span>
          </p>
          <div className="sd-ws-note"><b>Teacher feedback</b>Neat diagrams, Aarav. Revise the sign convention in Q2 before Friday’s quiz — that one rule decides most numericals.</div>
        </div>
        <div className="sd-card sd-teach-flow">
          <span className="sd-label">Lesson-material workflow</span>
          <ol className="sd-teach-steps">
            {steps.map(([t, d], i) => (
              <li key={t}><span className="n">{i + 1}</span><b>{t}</b><span>{d}</span></li>
            ))}
          </ol>
        </div>
      </div>
      <p className="sd-cap">Teacher workspace · Worksheet correction and feedback — illustrative records</p>
    </div>
  );
}

function ParentVisual() {
  return (
    <div className="sd-visual-wrap">
      <div className="sd-parent-mosaic">
        <div className="sd-card sd-parent-card">
          <span className="sd-label">Attendance · This term</span>
          <div className="sd-att-row">
            <div className="sd-att-ring"><i>92%</i></div>
            <div><h5>Present 46 of 50 days</h5><p>Recorded by the school and published to parents. Two absences were in the week of the Science test.</p></div>
          </div>
        </div>
        <div className="sd-card sd-parent-card">
          <span className="sd-label">Published results</span>
          <h5>Unit test · Class X-A</h5>
          <div className="sd-result-rows">
            <div><span>Science — Light</span><b>17 / 20</b></div>
            <div><span>Mathematics — Quadratic Equations</span><b>15 / 20</b></div>
            <div><span>English — A Letter to God</span><b>18 / 20</b></div>
            <div><span>Social Science — Nationalism in India</span><b>16 / 20</b></div>
          </div>
        </div>
        <div className="sd-card sd-parent-card">
          <span className="sd-label">Teacher feedback</span>
          <p className="sd-parent-quote">“Neat diagrams, Aarav. Revise the sign convention before Friday’s quiz — that one rule decides most numericals.”</p>
          <p>Meera Nair · Science, on the Light worksheet</p>
        </div>
        <div className="sd-card sd-parent-card">
          <span className="sd-label">Academic progress</span>
          <h5>Science, across the term</h5>
          <div className="sd-trend">
            <p className="sd-trend-axis">Assessment score · % of marks</p>
            <svg viewBox="0 0 340 118" role="img" aria-label="Science assessment scores across the term: 68 percent in June, 74 in July, 72 in August, 84 in September and 88 in October, on a scale of 0 to 100 percent">
              <g stroke="currentColor" opacity=".14">
                <line x1="34" y1="10" x2="332" y2="10" /><line x1="34" y1="34" x2="332" y2="34" />
                <line x1="34" y1="58" x2="332" y2="58" /><line x1="34" y1="82" x2="332" y2="82" />
                <line x1="34" y1="106" x2="332" y2="106" />
              </g>
              <g fontSize="10" fill="currentColor" opacity=".55">
                <text x="18" y="13">100</text><text x="24" y="61">50</text><text x="27" y="109">0</text>
              </g>
              <polyline points="52,41 120,35 188,37 256,25 324,21" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="sd-trend-line" />
              <g className="sd-trend-dots">
                <circle cx="52" cy="41" r="4.5" /><circle cx="120" cy="35" r="4.5" /><circle cx="188" cy="37" r="4.5" />
                <circle cx="256" cy="25" r="4.5" /><circle cx="324" cy="21" r="4.5" />
              </g>
              <g fontSize="11" fontWeight="700" className="sd-trend-dots">
                <text x="42" y="30">68%</text><text x="110" y="24">74%</text><text x="178" y="26">72%</text>
                <text x="246" y="14">84%</text><text x="310" y="10">88%</text>
              </g>
            </svg>
            <div className="sd-trend-labels"><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span></div>
          </div>
          <p>Steady improvement since August, with the latest chapter his strongest so far.</p>
        </div>
      </div>
      <p className="sd-cap">Parent workspace · Aarav, Class X-A — illustrative records, not a real school’s results</p>
    </div>
  );
}

function SchoolVisual() {
  const att: [string, number][] = [["X-A", 95], ["X-B", 91], ["IX-A", 96], ["IX-B", 93], ["VIII-A", 94]];
  return (
    <div className="sd-visual-wrap">
      <div className="sd-card sd-school-dash">
        <div className="sd-dash-head"><b>Academic overview</b><span>Wednesday · Term 1</span></div>
        <div className="sd-dash-kpis">
          <div className="sd-dash-kpi"><b>24</b><span>Classes and sections, VI–X</span></div>
          <div className="sd-dash-kpi"><b>94%</b><span>Students present today, all classes</span></div>
          <div className="sd-dash-kpi"><b>18</b><span>Assessments published this term</span></div>
        </div>
        <div className="sd-dash-grid">
          <div className="sd-dash-panel">
            <h5>Classes and sections</h5>
            <div className="sd-class-chips">
              {["X-A", "X-B", "IX-A", "IX-B", "VIII-A", "VIII-B", "VII-A", "VI-A"].map((c) => <span key={c}>{c}</span>)}
            </div>
            <p>Subjects, timetables and role-based access managed per section. Class X-A is on Science — Light at 10:30 today.</p>
          </div>
          <div className="sd-dash-panel">
            <h5>Attendance today</h5>
            <p className="sd-att-note">Share of students present today, by class.</p>
            <div className="sd-att-bars">
              {att.map(([c, v]) => (
                <div className="sd-att-bar" key={c}><span>{c}</span><span className="track"><i style={{ width: `${v}%` }} /></span><em>{v}%</em></div>
              ))}
            </div>
          </div>
          <div className="sd-dash-panel">
            <h5>Assessments</h5>
            <div className="sd-assess-rows">
              <div><span><b>Class X Science unit test</b><small>Light – Reflection and Refraction</small></span><em>Published</em></div>
              <div><span><b>Class X Mathematics test</b><small>Quadratic Equations</small></span><em>Published</em></div>
              <div><span><b>Class IX English test</b><small>Reading and writing</small></span><em className="pending">Marking</em></div>
            </div>
          </div>
          <div className="sd-dash-panel">
            <h5>Academic planning</h5>
            <p>Chapter plans organised by class and subject, with teachers assigned to each section. The school keeps control of curriculum, timetable and teaching methods — Seniors holds the record.</p>
          </div>
        </div>
      </div>
      <p className="sd-cap">School workspace · Classes, attendance and assessments — illustrative records, not a real school’s results</p>
    </div>
  );
}

const VISUALS = [<StudentVisual key="s" />, <TeacherVisual key="t" />, <ParentVisual key="p" />, <SchoolVisual key="sc" />];

const CYCLE: [string, string][] = [
  ["Classroom", "The teacher introduces the topic the way they already teach — blackboard, textbook and discussion. The lesson materials are organised in Seniors."],
  ["Learning at home", "The student revisits the same lesson, works through the teacher’s materials and returns to whatever was not understood."],
  ["Practice & feedback", "Assigned work — handwritten where it belongs — is reviewed with marks and feedback the student can actually use to revise."],
  ["Progress & discovery", "Students, teachers and parents follow progress over time, and school activities open up learning beyond the textbook."],
];

export function SeniorsDiscover() {
  return (
    <div id="seniors-more" className="sp-auth sd">
      <section className="sd-section">
        <Intro eyebrow="Everyday school life" title="Learning should not stop at the school gate." text="Familiar moments from the school week — and what Seniors is designed to provide in each one." />
        <div className="sd-compare">
          <div className="moment chead">A familiar moment</div>
          <div className="with chead">With Seniors</div>
          {COMPARE.map(([a, b], i) => (
            <Fragment key={a}>
              <div className={`moment rowline${i === COMPARE.length - 1 ? " clast" : ""}`}>{a}</div>
              <div className={`with rowline${i === COMPARE.length - 1 ? " clast" : ""}`}>{b}</div>
            </Fragment>
          ))}
        </div>
      </section>

      <section className="sd-section">
        <Intro eyebrow="Our vision" title="Bridging the traditional classroom with modern digital education." text="Modern education should be within reach of every school. Seniors is built around the way teachers already teach, bringing classroom lessons, handwritten work and academic guidance into a connected digital experience, regardless of a school’s resources. Our vision is to make technology a natural extension of education, not a replacement for it." />
        <figure className="sd-vision-figure">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet={VISION_DARK} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={VISION_LIGHT} width={2048} height={1152} alt="Minimalist fine-ink editorial illustration with no human figures: an open ruled notebook with handwritten work beside a chalkboard with chalk markings, the handwriting gradually becoming a structured digital workspace of lesson cards and a timetable grid, in black ink with subtle sky-blue accents on paper" />
          </picture>
          <figcaption>Handwritten lessons and chalk, carried into a connected digital workspace.</figcaption>
        </figure>
      </section>

      {ROLES.map((role, i) => (
        <section className="sd-section" key={role.eyebrow}>
          <Intro eyebrow={role.eyebrow} title={role.title} text={role.text} />
          <ul className="sd-benefits">
            {role.benefits.map((b) => <li key={b}>{b}</li>)}
          </ul>
          {VISUALS[i]}
        </section>
      ))}

      <section className="sd-section">
        <Intro eyebrow="How Seniors connects learning" title="From the classroom to confident revision" text="One connected cycle, whatever the subject — from the first lesson in class to revision at home, and back again." />
        <ol className="sd-cycle">
          {CYCLE.map(([t, d], i) => (
            <li key={t}><b>{t}</b><p>{d}</p>{i < CYCLE.length - 1 && <span aria-hidden="true" className="sd-arrow">→</span>}</li>
          ))}
        </ol>
        <p className="sd-cycle-return">↺ What progress shows shapes the next lesson — <b>back in the classroom</b>, where the cycle begins again.</p>
      </section>

      <section className="sd-section sd-section-devices">
        <Intro eyebrow="Devices and access" title="Learn on your preferred device." text="Designed for iOS, Android and Windows through supported web browsers." />
        <div className="sd-devices-show">
          <div className="sd-device-laptop">
            <div className="sd-screen">
              <div className="sd-mini-top">
                <span className="sd-mini-brand"><Image src="/assets/seniors/seniors-logo.png" alt="" width={24} height={24} className="sp-auth-logo" aria-hidden />Seniors</span>
                <span className="sd-mini-nav"><b>Classes</b><span>Assignments</span><span>Progress</span></span>
              </div>
              <span className="sd-label">Student workspace · Class X-A · Wednesday</span>
              <h5>Good morning, Aarav</h5>
              <div className="sd-mini-card">
                <span className="sd-mini-chip">Continuing lesson · Today 10:30</span>
                <b>Science — Light: Reflection and Refraction</b>
                <p>Concave mirror diagrams from class, with the sign convention your teacher emphasised.</p>
                <div className="sd-progress" aria-hidden="true"><i /></div>
              </div>
              <div className="sd-mini-rows">
                <div><b>Homework · Mathematics</b><span>Quadratic Equations · Due tomorrow</span></div>
                <div><b>Teacher feedback</b><span>Science worksheet · 8/10</span></div>
                <div><b>Next class</b><span>Hindi · 11:15</span></div>
              </div>
            </div>
            <div className="sd-device-base" aria-hidden="true" />
          </div>
          <div className="sd-device-phone">
            <div className="sd-notch" aria-hidden="true" />
            <div className="sd-mini-top">
              <span className="sd-mini-brand"><Image src="/assets/seniors/seniors-logo.png" alt="" width={21} height={21} className="sp-auth-logo" aria-hidden />Seniors</span>
            </div>
            <span className="sd-label">Class X-A · Wednesday</span>
            <h5>Good morning, Aarav</h5>
            <div className="sd-mini-card">
              <span className="sd-mini-chip">Continuing · 10:30</span>
              <b>Science — Light</b>
              <p>Reflection and Refraction</p>
              <div className="sd-progress" aria-hidden="true"><i /></div>
            </div>
            <div className="sd-mini-rows">
              <div><b>Homework</b><span>Maths · Due tomorrow</span></div>
              <div><b>Feedback</b><span>Science · 8/10</span></div>
              <div><b>Next</b><span>Hindi · 11:15</span></div>
            </div>
          </div>
        </div>
        <p className="sd-device-labels"><span>iOS</span><span>Android</span><span>Windows</span></p>
        <p className="sd-cap sd-cap-center">The same Seniors student workspace on laptop and phone — timetable, lesson, homework and feedback · Illustrative records</p>
      </section>

      <section className="sd-section sd-close">
        <Intro eyebrow="Discover Seniors" title="Bring your school day together." text="Seniors is preparing for school pilots. Discover how it could fit into your school’s academic environment." />
        <div className="sd-cta-row">
          <Link href="/seniors/login" className="sd-cta sd-cta-ghost">Sign In</Link>
          <Link href="/seniors/request-pilot" className="sd-cta">Request a School Pilot</Link>
        </div>
      </section>

      <footer className="sd-footer">
        <span className="sd-foot-brand">
          <Image src="/assets/seniors/seniors-logo.png" alt="" width={30} height={30} className="sp-auth-logo" aria-hidden />
          <span>Seniors · Learn the way your school teaches.</span>
        </span>
        <nav aria-label="Seniors footer">
          <Link href="/seniors/request-pilot">Contact</Link>
          <Link href="/seniors/privacy">Privacy Policy</Link>
          <Link href="/seniors/about">Terms of Service</Link>
        </nav>
      </footer>
    </div>
  );
}
