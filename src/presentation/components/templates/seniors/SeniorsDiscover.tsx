import Link from "next/link";
import { SeniorsBrandMark } from "./SeniorsBrandMark";
import "./seniors-auth-theme.css";
import "./seniors-discover.css";

/**
 * Discover Seniors — finalised 17B V3 (Timetable Grid), static marketing
 * content below the approved email-only login on the same one page.
 * No animation, parallax or autoplay. All records shown are illustrative.
 */

function Intro({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="sd-intro">
      <p className="sd-eyebrow">{eyebrow}</p>
      <h2 className="sp-auth-ink">{title}</h2>
      <p className="sp-auth-muted">{text}</p>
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

const TIMETABLE: [string, string[]][] = [
  ["8:00", ["Science", "Maths", "English", "Social Sc.", "Hindi"]],
  ["8:45", ["Maths", "Science", "Hindi", "English", "Social Sc."]],
  ["9:30", ["English", "Social Sc.", "Maths", "Science", "Comp."]],
  ["10:30", ["Social Sc.", "English", "Science", "Maths", "Hindi"]],
  ["11:15", ["Hindi", "Maths", "Social Sc.", "Comp.", "English"]],
  ["12:40", ["Science", "Comp.", "English", "Hindi", "Maths"]],
  ["1:25", ["Maths", "Hindi", "Science", "Social Sc.", "English"]],
  ["2:10", ["Comp.", "Social Sc.", "Hindi", "Maths", "Science"]],
];

function StudentVisual() {
  return (
    <figure className="sd-visual">
      <div className="sd-visual-head"><strong>Class X-A · Weekly timetable</strong><span>CBSE · Mon–Fri</span></div>
      <div className="sd-table-wrap">
        <table className="sd-table">
          <thead><tr><th>Time</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th></tr></thead>
          <tbody>
            <tr className="sd-band"><td colSpan={6}>Assembly · 7:45–8:00</td></tr>
            {TIMETABLE.slice(0, 3).map(([t, row]) => (
              <tr key={t}><th>{t}</th>{row.map((c, i) => <td key={i} className={i === 2 ? "sd-today" : undefined}>{c}</td>)}</tr>
            ))}
            <tr className="sd-band"><td colSpan={6}>Short break · 10:15–10:30</td></tr>
            {TIMETABLE.slice(3, 5).map(([t, row]) => (
              <tr key={t}><th>{t}</th>{row.map((c, i) => <td key={i} className={i === 2 ? "sd-today" : undefined}>{c}</td>)}</tr>
            ))}
            <tr className="sd-band"><td colSpan={6}>Lunch break · 12:00–12:40</td></tr>
            {TIMETABLE.slice(5).map(([t, row]) => (
              <tr key={t}><th>{t}</th>{row.map((c, i) => <td key={i} className={i === 2 ? "sd-today" : undefined}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sd-note">Social Sc. = Social Science · Comp. = Computer · Wednesday highlighted</p>
      <div className="sd-cards">
        <div><span>Continuing lesson · Today 10:30</span><strong>Science — Light: Reflection and Refraction</strong><p>Concave mirror diagrams from class, with the sign convention your teacher emphasised.</p></div>
        <div><span>Homework</span><strong>Mathematics — Quadratic Equations</strong><p>Exercise 4.2, questions 1–6. Show each step of factorisation. Due tomorrow.</p></div>
        <div><span>Coming up</span><strong>English — A Letter to God</strong><p>Read the chapter before Thursday’s class; questions follow in Seniors.</p></div>
      </div>
      <figcaption>Student workspace · Class X-A — illustrative timetable and records</figcaption>
    </figure>
  );
}

function TeacherVisual() {
  return (
    <figure className="sd-visual">
      <div className="sd-visual-head"><strong>Class X-A · Science worksheet</strong><span>Light – Reflection and Refraction · 8/10</span></div>
      <div className="sd-worksheet">
        <p><b>Q1.</b> An object is placed 20 cm in front of a concave mirror of focal length 15 cm. Find the image distance.</p>
        <p className="sd-hand">u = −20 cm, f = −15 cm; 1/v = 1/f − 1/u = −1/15 + 1/20 = −1/60, so v = −60 cm — real, inverted, magnified ✓</p>
        <p><b>Q2.</b> State the sign convention for distances measured against the incident light.</p>
        <p className="sd-hand">They are taken as <s>positive</s> negative</p>
        <p><b>Q3.</b> Draw the ray diagram for an object beyond C.</p>
        <p className="sd-hand">Diagram drawn; image between F and C — real, inverted, diminished ✓</p>
        <div className="sd-feedback"><span>Teacher feedback</span><p>Neat diagrams, Aarav. Revise the sign convention in Q2 before Friday’s quiz — that one rule decides most numericals.</p></div>
      </div>
      <ol className="sd-steps">
        {[
          ["Material organised once", "Chapter notes, worksheet and diagram sheet filed under the chapter, ready to reuse next year."],
          ["Assignment set in class", "Mirror and lens numericals shared with Class X-A, due tomorrow."],
          ["Handwritten work submitted", "Students submit their written solutions, ready for the teacher to review."],
          ["Corrected with feedback", "Marks and comments returned on the worksheet itself, beside the student’s own writing."],
          ["Topics that need attention", "Quiz and worksheet records show the sign convention needs one more class."],
        ].map(([t, d], i) => <li key={t}><b>{i + 1}</b><div><strong>{t}</strong><p>{d}</p></div></li>)}
      </ol>
      <figcaption>Teacher workspace · Worksheet correction and feedback — illustrative records</figcaption>
    </figure>
  );
}

function ParentVisual() {
  const bars: [string, number][] = [["Jun", 68], ["Jul", 74], ["Aug", 72], ["Sep", 84], ["Oct", 88]];
  return (
    <figure className="sd-visual">
      <div className="sd-cards sd-cards-2">
        <div><span>Attendance · This term</span><strong className="sd-big">92%</strong><p>Present 46 of 50 days. Recorded by the school and published to parents.</p></div>
        <div><span>Published results · Unit test, Class X-A</span>
          <ul className="sd-rows">
            <li>Science — Light <b>17 / 20</b></li>
            <li>Mathematics — Quadratic Equations <b>15 / 20</b></li>
            <li>English — A Letter to God <b>18 / 20</b></li>
            <li>Social Science — Nationalism in India <b>16 / 20</b></li>
          </ul>
        </div>
      </div>
      <div className="sd-feedback"><span>Teacher feedback</span><p>“Neat diagrams, Aarav. Revise the sign convention before Friday’s quiz — that one rule decides most numericals.”</p><p className="sd-note">Meera Nair · Science, on the Light worksheet</p></div>
      <div className="sd-chart" role="img" aria-label="Illustrative Science assessment scores rising from 68 percent in June to 88 percent in October, on a 0 to 100 percent scale">
        <span>Academic progress · Science, across the term · Assessment score, % of marks (0–100)</span>
        <div className="sd-bars">
          {bars.map(([m, v]) => (
            <div key={m} className="sd-bar"><em>{v}%</em><i style={{ height: `${v}%` }} /><span>{m}</span></div>
          ))}
        </div>
        <p>Steady improvement since August, with the latest chapter his strongest so far.</p>
      </div>
      <figcaption>Parent workspace · Aarav, Class X-A — illustrative records, not a real school’s results</figcaption>
    </figure>
  );
}

function SchoolVisual() {
  const att: [string, number][] = [["X-A", 95], ["X-B", 91], ["IX-A", 96], ["IX-B", 93], ["VIII-A", 94]];
  return (
    <figure className="sd-visual">
      <div className="sd-visual-head"><strong>Academic overview</strong><span>Wednesday · Term 1</span></div>
      <div className="sd-cards sd-cards-3">
        <div><strong className="sd-big">24</strong><p>Classes and sections, VI–X</p></div>
        <div><strong className="sd-big">94%</strong><p>Students present today, all classes</p></div>
        <div><strong className="sd-big">18</strong><p>Assessments published this term</p></div>
      </div>
      <div className="sd-cards sd-cards-2">
        <div><span>Attendance today · Share of students present, by class</span>
          <ul className="sd-rows">{att.map(([c, v]) => <li key={c}>{c} <b>{v}% present</b></li>)}</ul>
        </div>
        <div><span>Assessments</span>
          <ul className="sd-rows">
            <li>Class X Science unit test — Light <b>Published</b></li>
            <li>Class X Mathematics test — Quadratic Equations <b>Published</b></li>
            <li>Class IX English test — Reading and writing <b>Marking</b></li>
          </ul>
        </div>
      </div>
      <p className="sd-note">Classes and sections X-A, X-B, IX-A, IX-B, VIII-A, VIII-B, VII-A, VI-A — subjects, timetables and role-based access managed per section. The school keeps control of curriculum, timetable and teaching methods — Seniors holds the record.</p>
      <figcaption>School workspace · Classes, attendance and assessments — illustrative records, not a real school’s results</figcaption>
    </figure>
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
          <div className="sd-compare-head"><span>A familiar moment</span><span>With Seniors</span></div>
          {COMPARE.map(([a, b]) => (
            <div className="sd-compare-row" key={a}><p>{a}</p><p>{b}</p></div>
          ))}
        </div>
      </section>

      <section className="sd-section">
        <Intro eyebrow="Our vision" title="Bridging the traditional classroom with modern digital education." text="Modern education should be within reach of every school. Seniors is built around the way teachers already teach, bringing classroom lessons, handwritten work and academic guidance into a connected digital experience, regardless of a school’s resources. Our vision is to make technology a natural extension of education, not a replacement for it." />
        <figure className="sd-visual sd-vision">
          <svg viewBox="0 0 960 420" role="img" aria-label="Editorial ink illustration of a blackboard and an open ruled notebook with handwritten lesson notes transitioning into a structured digital workspace" className="sd-vision-img">
            <rect x="60" y="60" width="360" height="220" rx="6" fill="none" stroke="currentColor" strokeWidth="3" />
            <path d="M95 115h190M95 150h260M95 185h150M95 220h220" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".65" />
            <path d="M95 115c40-18 70 10 110-4M95 185c35-14 60 8 95-2" fill="none" stroke="var(--sd-vision-accent)" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M90 385c55-22 110-22 165 0v38c-55-22-110-22-165 0zM255 385c55-22 110-22 165 0v38c-55-22-110-22-165 0zM255 385v38" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M110 398h120M110 410h120M275 398h120M275 410h120" stroke="currentColor" strokeWidth="1.5" opacity=".45" />
            <path d="M455 210h90M515 180l32 30-32 30" fill="none" stroke="var(--sd-vision-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="580" y="80" width="320" height="230" rx="18" fill="none" stroke="currentColor" strokeWidth="3" />
            <path d="M580 125h320" stroke="currentColor" strokeWidth="2" opacity=".5" />
            <circle cx="610" cy="103" r="6" fill="var(--sd-vision-accent)" /><circle cx="638" cy="103" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M620 165h170M620 200h240M620 235h130" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
            <rect x="620" y="258" width="110" height="30" rx="15" fill="var(--sd-vision-accent)" opacity=".85" />
            <rect x="745" y="258" width="110" height="30" rx="15" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M650 365h180" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".5" />
          </svg>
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
            <li key={t}><b>{i + 1}</b><strong>{t}</strong><p>{d}</p>{i < CYCLE.length - 1 && <span aria-hidden="true" className="sd-arrow">→</span>}</li>
          ))}
        </ol>
        <p className="sd-cycle-return">↺ What progress shows shapes the next lesson — back in the classroom, where the cycle begins again.</p>
      </section>

      <section className="sd-section">
        <Intro eyebrow="Devices and access" title="Learn on your preferred device." text="Designed for iOS, Android and Windows through supported web browsers." />
        <figure className="sd-visual sd-devices">
          <div className="sd-device-row">
            <div className="sd-laptop">
              <div className="sd-screen">
                <span className="sd-screen-brand">Seniors</span>
                <strong>Good morning, Aarav</strong>
                <p>Student workspace · Class X-A · Wednesday</p>
                <ul className="sd-rows">
                  <li>Continuing lesson · 10:30 <b>Science — Light</b></li>
                  <li>Homework · Mathematics <b>Due tomorrow</b></li>
                  <li>Teacher feedback · Science worksheet <b>8/10</b></li>
                  <li>Next class <b>Hindi · 11:15</b></li>
                </ul>
              </div>
            </div>
            <div className="sd-phone">
              <div className="sd-screen">
                <span className="sd-screen-brand">Seniors</span>
                <strong>Good morning, Aarav</strong>
                <p>Class X-A · Wednesday</p>
                <ul className="sd-rows">
                  <li>Continuing <b>Science — Light</b></li>
                  <li>Homework <b>Maths</b></li>
                  <li>Feedback <b>8/10</b></li>
                </ul>
              </div>
            </div>
          </div>
          <p className="sd-device-labels"><span>iOS</span><span>Android</span><span>Windows</span></p>
          <figcaption>The same Seniors student workspace on laptop and phone — timetable, lesson, homework and feedback · Illustrative records</figcaption>
        </figure>
      </section>

      <section className="sd-section sd-close">
        <Intro eyebrow="Discover Seniors" title="Bring your school day together." text="Seniors is preparing for school pilots. Discover how it could fit into your school’s academic environment." />
        <div className="sd-cta">
          <Link href="/seniors/login" className="sp-auth-btn sd-cta-btn">Sign in</Link>
          <Link href="/seniors/request-pilot" className="sd-cta-btn sd-cta-outline">Request a school pilot</Link>
        </div>
      </section>

      <footer className="sd-footer">
        <SeniorsBrandMark />
        <nav aria-label="Seniors footer">
          <Link href="/seniors/request-pilot">Contact</Link>
          <Link href="/seniors/privacy">Privacy Policy</Link>
          <Link href="/seniors/about">About</Link>
        </nav>
        <p>Learn the way your school teaches.</p>
      </footer>
    </div>
  );
}
