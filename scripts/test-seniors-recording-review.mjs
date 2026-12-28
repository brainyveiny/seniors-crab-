import assert from "node:assert/strict";
import {parseTranscript, extractSmartNotes, formatNotesMarkdown} from "../src/domain/seniors/live-class-notes.ts";
const cues = parseTranscript(`WEBVTT

00:00:01.000 --> 00:00:06.000
Important for the exam: explain refraction.

00:00:07.000 --> 00:00:12.000
For homework, complete the worksheet.

00:00:13.000 --> 00:00:18.000
Today we are learning optics.

00:00:19.000 --> 00:00:24.000
This question was repeated in last year's exam.

00:00:25.000 --> 00:00:29.000
This is not important for the exam.
`);
const notes = extractSmartNotes(cues);
assert.equal(cues[0].speaker,"Teacher");
assert.equal(cues[0].text,"Important for the exam: explain refraction.");
assert.equal(notes.reviewGroups.exam.length,1);
assert.equal(notes.reviewGroups.exam[0].timeSec,1);
assert.equal(notes.reviewGroups.assignment[0].timeSec,7);
assert.equal(notes.reviewGroups.topic[0].timeSec,13);
assert.equal(notes.reviewGroups["past-paper"][0].timeSec,19);
assert.equal(extractSmartNotes(cues,12).reviewGroups["past-paper"].length,0);
assert.equal(parseTranscript("Important for the exam: explain optics")[0].timing,"estimated");
assert.match(formatNotesMarkdown({subject:"Optics"}, cues, notes), /Past-paper claim \(unverified\)/);
assert.match(formatNotesMarkdown({subject:"Optics"}, parseTranscript("Important for the exam: explain optics"), extractSmartNotes(parseTranscript("Important for the exam: explain optics"))), /approx\. 00:00/);
console.log("PASS: 11 synthetic caption assertions; exact source text/times, category isolation, negated exam, cutoff, estimated time, provenance warning");

import {normalizeClassRecordingReference,validateClassRecordingBody} from "../src/domain/seniors/class-recording-reference.ts";
const validUrl = "https://school.example/teacher-recording.mp4";
assert.equal(normalizeClassRecordingReference(validUrl),validUrl);
assert.equal(normalizeClassRecordingReference("/synthetic/teacher-recording.webm"),"/synthetic/teacher-recording.webm");
for (const invalid of [
  "https://school.example/teacher-recording.mp4?token=secret",
  "https://user:secret@school.example/teacher-recording.mp4",
  "http://school.example/teacher-recording.mp4",
  "//school.example/teacher-recording.mp4",
  "javascript:foo.mp4",
  "https://school.example/teacher-recording.mp4#secret",
  "https://school.example/not-video.html",
]) assert.equal(normalizeClassRecordingReference(invalid),"");
const body = JSON.stringify({source:"class_recording",url:validUrl});
assert.equal(validateClassRecordingBody(body),true);
assert.equal(validateClassRecordingBody(body,"https://school.example/other.mp4?token=secret"),false);
assert.equal(validateClassRecordingBody(JSON.stringify({source:"class_recording",url:validUrl+"?token=secret"})),false);
assert.equal(validateClassRecordingBody(JSON.stringify({source:"class_recording",url:validUrl,secret:"token"})),false);
console.log("PASS: 13 approved recording reference checks; no credential/query persistence or extra JSON fields");
