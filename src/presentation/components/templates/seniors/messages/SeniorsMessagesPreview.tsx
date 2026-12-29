import styles from "./messages.module.css";

const sampleContacts = [
  { initial: "T", name: "Sample teacher", role: "Teacher" },
  { initial: "C", name: "Sample classmate", role: "Student" },
];

export function SeniorsMessagesPreview() {
  return <section className={styles.page} aria-label="Seniors Messages visual preview">
    <header className={styles.heading}>
      <div><span className={styles.eyebrow}>SENIORS.</span><h1>Seniors Messages</h1><p>Keep school conversations and learning materials in one place.</p></div>
      <span className={styles.status} style={{borderColor:"#b45309"}}>Preview · Messaging disabled</span>
    </header>
    <div className={styles.notice} style={{borderColor:"#b45309"}} role="note">Fictional examples only. Messages, contact search, file sharing and reporting are not connected or available in this preview.</div>
    <div className={`${styles.grid} ${styles.previewGrid}`}>
      <aside className={styles.directory} aria-label="Sample school contacts">
        <h2>School contacts</h2><p>Find someone you are allowed to contact.</p>
        <label htmlFor="sample-message-search">Name or student ID</label><input id="sample-message-search" placeholder="Search contacts" disabled/>
        <div className={styles.results}><p>Example conversations</p>
          {sampleContacts.map((contact,i)=><button type="button" key={contact.name} className={styles.contact} aria-pressed={i===0} disabled>
            <span className={styles.avatar} aria-hidden="true">{contact.initial}</span><span className={styles.contactName}><strong>{contact.name}</strong><small>{contact.role}</small></span><span aria-hidden="true">›</span>
          </button>)}
        </div>
      </aside>
      <article className={styles.chat} aria-label="Sample conversation">
        <div className={styles.chatHeader}><div className={styles.chatWho}><h2>Sample teacher</h2><p>Teacher · Fictional conversation</p></div><button type="button" disabled>Block</button></div>
        <label className={styles.find}><span className={styles.srOnly}>Search example conversation</span><input placeholder="Find a message" disabled/></label>
        <div className={styles.timeline} role="region" aria-label="Example conversation messages" tabIndex={0}>
          <div className={styles.bubble}><p>Remember to revise the light reaction before tomorrow’s class.</p><button className={styles.material} type="button" disabled>Open learning material ↗</button><small>09:10 · Sample</small><div className={styles.actions}><button type="button" disabled>Reply</button><button type="button" disabled>Report</button></div></div>
          <div className={styles.bubble} data-mine="true"><blockquote>Remember to revise the light reaction before tomorrow’s class.</blockquote><p>Thank you! I’ll review my notes.</p><small>Edited · 09:12 · Sample</small><div className={styles.actions}><button type="button" disabled>Reply</button><button type="button" disabled>Edit</button><button type="button" disabled>Delete</button></div></div>
          <div className={styles.bubble} data-mine="true"><p>This message was deleted.</p><small>09:13 · Sample</small></div>
        </div>
        <div className={styles.compose}><label htmlFor="sample-message-draft" className={styles.srOnly}>Message</label><div style={{display:"flex",gap:8,alignItems:"flex-end"}}><textarea id="sample-message-draft" rows={2} placeholder="Write a school message" disabled/><button type="button" disabled>Send</button></div><button type="button" disabled>Share a learning material</button></div>
      </article>
    </div>
  </section>;
}
