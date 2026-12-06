(() => {
  "use strict";

  const STORAGE_KEY = "lesson_tracker_students_v2";
  const BACKUP_META_KEY = "lesson_tracker_last_backup_v1";
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  const TERM_LABELS = {
    term1: "Term 1",
    term2: "Term 2",
    term3: "Term 3",
    year: "Whole Year"
  };

  // State
  let students = [];
  let activeStudentId = null;
  let currentTerm = "term1";
  let currentSubject = "all";
  let currentStatusFilter = "all";
  let toastTimer = null;

  // DOM Elements
  const studentsView = document.getElementById("students-view");
  const lessonsView = document.getElementById("lessons-view");
  const globalStatsEl = document.getElementById("global-stats");
  const offlineBadgeEl = document.getElementById("offline-badge");

  const addStudentForm = document.getElementById("add-student-form");
  const studentNameInput = document.getElementById("student-name-input");
  const studentYearsInput = document.getElementById("student-years-input");
  const studentMonthsInput = document.getElementById("student-months-input");
  const studentsListEl = document.getElementById("students-list");

  const lastBackupIndicatorEl = document.getElementById("last-backup-indicator");
  const exportBtn = document.getElementById("export-btn");
  const importFileInput = document.getElementById("import-file-input");

  const backBtn = document.getElementById("back-btn");
  const openTemplateBtn = document.getElementById("open-template-btn");
  const deleteStudentBtn = document.getElementById("delete-student-btn");
  const detailStudentNameEl = document.getElementById("detail-student-name");
  const detailStudentMetaEl = document.getElementById("detail-student-meta");

  const termButtons = document.querySelectorAll(".term-btn");
  const subjectFilterSelect = document.getElementById("subject-filter-select");
  const activeScopeLabelEl = document.getElementById("active-scope-label");
  const subjectSuggestionsEl = document.getElementById("subject-suggestions");

  const addLessonForm = document.getElementById("add-lesson-form");
  const lessonSubjectInput = document.getElementById("lesson-subject-input");
  const lessonTermSelect = document.getElementById("lesson-term-select");
  const lessonTitleInput = document.getElementById("lesson-title-input");
  const lessonNoteInput = document.getElementById("lesson-note-input");
  const lessonsListEl = document.getElementById("lessons-list");

  const tabButtons = document.querySelectorAll(".tab-btn");
  const countAllEl = document.getElementById("count-all");
  const countTodoEl = document.getElementById("count-todo");
  const countCompletedEl = document.getElementById("count-completed");

  const commentsHeadingEl = document.getElementById("comments-heading");
  const termCommentInput = document.getElementById("term-comment-input");

  // Modal Elements
  const templateModal = document.getElementById("template-modal");
  const modalBackdrop = document.getElementById("modal-backdrop");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const templateScopeSelect = document.getElementById("template-scope-select");
  const templatePreviewOutput = document.getElementById("template-preview-output");
  const copyFilledBtn = document.getElementById("copy-filled-btn");
  const downloadTemplateBtn = document.getElementById("download-template-btn");

  const toastEl = document.getElementById("toast");

  // -------------------- Helpers --------------------
  function generateId(prefix = "id") {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `${prefix}_${window.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2400);
  }

  function formatAge(years, months) {
    const y = Number.isFinite(Number(years)) ? Math.max(0, Math.floor(Number(years))) : 0;
    const m = Number.isFinite(Number(months)) ? Math.max(0, Math.min(11, Math.floor(Number(months)))) : 0;
    return `${y}y ${m}m (${y} ${y === 1 ? "year" : "years"}, ${m} ${m === 1 ? "month" : "months"})`;
  }

  function normalizeTerm(term) {
    return ["term1", "term2", "term3"].includes(term) ? term : "term1";
  }

  function sanitizeStudents(rawList) {
    return rawList
      .filter((item) => item && typeof item === "object" && typeof item.name === "string")
      .map((student) => {
        const rawComments =
          student.termComments && typeof student.termComments === "object"
            ? student.termComments
            : {};
        return {
          id: typeof student.id === "string" ? student.id : generateId("stu"),
          name: student.name.trim(),
          ageYears: Number.isFinite(Number(student.ageYears)) ? Number(student.ageYears) : 0,
          ageMonths: Number.isFinite(Number(student.ageMonths)) ? Number(student.ageMonths) : 0,
          termComments: {
            term1: typeof rawComments.term1 === "string" ? rawComments.term1 : "",
            term2: typeof rawComments.term2 === "string" ? rawComments.term2 : "",
            term3: typeof rawComments.term3 === "string" ? rawComments.term3 : ""
          },
          lessons: Array.isArray(student.lessons)
            ? student.lessons
                .filter((l) => l && typeof l === "object" && typeof l.title === "string")
                .map((lesson) => ({
                  id: typeof lesson.id === "string" ? lesson.id : generateId("les"),
                  subject:
                    typeof lesson.subject === "string" && lesson.subject.trim()
                      ? lesson.subject.trim()
                      : "General",
                  term: normalizeTerm(lesson.term),
                  title: lesson.title.trim(),
                  note: typeof lesson.note === "string" ? lesson.note.trim() : "",
                  completed: Boolean(lesson.completed),
                  createdAt:
                    typeof lesson.createdAt === "string"
                      ? lesson.createdAt
                      : new Date().toISOString()
                }))
            : []
        };
      });
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      students = raw ? sanitizeStudents(JSON.parse(raw)) : [];
    } catch (err) {
      console.error("Error loading students:", err);
      students = [];
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
    } catch (err) {
      console.error("Error saving students:", err);
      showToast("Storage full or blocked");
    }
  }

  function getActiveStudent() {
    return students.find((s) => s.id === activeStudentId) || null;
  }

  // -------------------- Navigation --------------------
  function openStudentsView() {
    activeStudentId = null;
    lessonsView.hidden = true;
    studentsView.hidden = false;
    renderStudentsView();
  }

  function openLessonsView(studentId) {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    activeStudentId = studentId;
    currentSubject = "all";
    currentStatusFilter = "all";
    syncTermUI();
    updateStatusTabUI();
    studentsView.hidden = true;
    lessonsView.hidden = false;
    renderLessonsView();
    window.scrollTo(0, 0);
  }

  // -------------------- View 1: Students List --------------------
  function renderStudentsView() {
    const totalStudents = students.length;
    let totalRemaining = 0;

    students.forEach((student) => {
      totalRemaining += student.lessons.filter((l) => !l.completed).length;
    });

    const studentWord = totalStudents === 1 ? "Student" : "Students";
    globalStatsEl.textContent = `${totalStudents} ${studentWord} • ${totalRemaining} Remaining`;

    studentsListEl.innerHTML = "";

    if (students.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No students yet. Add your first student above.";
      studentsListEl.appendChild(empty);
      updateBackupIndicator();
      return;
    }

    students.forEach((student) => {
      const total = student.lessons.length;
      const completed = student.lessons.filter((l) => l.completed).length;
      const remaining = total - completed;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "student-card";
      card.setAttribute("role", "listitem");

      const info = document.createElement("div");
      info.className = "student-info";

      const nameEl = document.createElement("h2");
      nameEl.className = "student-name";
      nameEl.textContent = student.name;

      const progressEl = document.createElement("p");
      progressEl.className = "student-progress";
      progressEl.textContent = `Age: ${student.ageYears}y ${student.ageMonths}m • ${completed} of ${total} completed`;

      info.appendChild(nameEl);
      info.appendChild(progressEl);

      const badge = document.createElement("span");
      badge.className = "status-badge";
      if (total > 0 && remaining === 0) {
        badge.classList.add("done");
        badge.textContent = "All Done";
      } else if (total === 0) {
        badge.classList.add("pending");
        badge.textContent = "0 lessons";
      } else {
        badge.classList.add("pending");
        badge.textContent = `${remaining} left`;
      }

      card.appendChild(info);
      card.appendChild(badge);
      card.addEventListener("click", () => openLessonsView(student.id));
      studentsListEl.appendChild(card);
    });

    updateBackupIndicator();
  }

  // -------------------- View 2: Lessons by Term & Subject --------------------
  function syncTermUI() {
    termButtons.forEach((btn) => {
      const active = btn.dataset.term === currentTerm;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    activeScopeLabelEl.textContent = TERM_LABELS[currentTerm];

    if (currentTerm !== "year") {
      lessonTermSelect.value = currentTerm;
      commentsHeadingEl.textContent = `${TERM_LABELS[currentTerm]} Comments`;
      termCommentInput.disabled = false;
      const student = getActiveStudent();
      termCommentInput.value = student ? student.termComments[currentTerm] || "" : "";
    } else {
      commentsHeadingEl.textContent = "Term 1–3 Comments (Select a Term tab to edit)";
      termCommentInput.disabled = true;
      const student = getActiveStudent();
      if (student) {
        termCommentInput.value = ["term1", "term2", "term3"]
          .map((t) => `${TERM_LABELS[t]}: ${student.termComments[t] || "(none)"}`)
          .join("\n");
      }
    }
  }

  function updateStatusTabUI() {
    tabButtons.forEach((btn) => {
      const active = btn.dataset.filter === currentStatusFilter;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function getTermLessons(student, termScope) {
    if (termScope === "year") return student.lessons;
    return student.lessons.filter((l) => l.term === termScope);
  }

  function refreshSubjectControls(student) {
    const scopeLessons = getTermLessons(student, currentTerm);
    const allStudentSubjects = Array.from(
      new Set(student.lessons.map((l) => l.subject))
    ).sort((a, b) => a.localeCompare(b));

    const scopeSubjects = Array.from(
      new Set(scopeLessons.map((l) => l.subject))
    ).sort((a, b) => a.localeCompare(b));

    subjectSuggestionsEl.innerHTML = "";
    allStudentSubjects.forEach((subj) => {
      const opt = document.createElement("option");
      opt.value = subj;
      subjectSuggestionsEl.appendChild(opt);
    });

    if (currentSubject !== "all" && !scopeSubjects.includes(currentSubject)) {
      currentSubject = "all";
    }

    subjectFilterSelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = `All Subjects (${scopeSubjects.length})`;
    subjectFilterSelect.appendChild(allOpt);

    scopeSubjects.forEach((subj) => {
      const opt = document.createElement("option");
      opt.value = subj;
      opt.textContent = subj;
      if (subj === currentSubject) opt.selected = true;
      subjectFilterSelect.appendChild(opt);
    });
  }

  function renderLessonsView() {
    const student = getActiveStudent();
    if (!student) {
      openStudentsView();
      return;
    }

    syncTermUI();
    refreshSubjectControls(student);

    detailStudentNameEl.textContent = student.name;
    const totalAll = student.lessons.length;
    const completedAll = student.lessons.filter((l) => l.completed).length;
    detailStudentMetaEl.textContent = `Age: ${student.ageYears}y ${student.ageMonths}m • ${completedAll} of ${totalAll} total completed`;

    const termLessons = getTermLessons(student, currentTerm);
    const subjectScopedLessons =
      currentSubject === "all"
        ? termLessons
        : termLessons.filter((l) => l.subject === currentSubject);

    const totalScoped = subjectScopedLessons.length;
    const completedScoped = subjectScopedLessons.filter((l) => l.completed).length;
    const todoScoped = totalScoped - completedScoped;

    countAllEl.textContent = String(totalScoped);
    countTodoEl.textContent = String(todoScoped);
    countCompletedEl.textContent = String(completedScoped);

    const visibleLessons = subjectScopedLessons.filter((lesson) => {
      if (currentStatusFilter === "todo") return !lesson.completed;
      if (currentStatusFilter === "completed") return lesson.completed;
      return true;
    });

    lessonsListEl.innerHTML = "";

    if (visibleLessons.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No lessons match the current term, subject, and status filter.";
      lessonsListEl.appendChild(empty);
      return;
    }

    const grouped = new Map();
    visibleLessons.forEach((lesson) => {
      if (!grouped.has(lesson.subject)) {
        grouped.set(lesson.subject, []);
      }
      grouped.get(lesson.subject).push(lesson);
    });

    grouped.forEach((lessonsInSubject, subjectName) => {
      const groupCard = document.createElement("section");
      groupCard.className = "subject-group";
      groupCard.setAttribute("role", "listitem");

      const groupHeader = document.createElement("div");
      groupHeader.className = "subject-group-header";

      const groupTitle = document.createElement("h3");
      groupTitle.className = "subject-group-title";
      groupTitle.textContent = subjectName;

      const doneInSubj = lessonsInSubject.filter((l) => l.completed).length;
      const groupCount = document.createElement("span");
      groupCount.className = "subject-group-count";
      groupCount.textContent = `${doneInSubj}/${lessonsInSubject.length} done`;

      groupHeader.appendChild(groupTitle);
      groupHeader.appendChild(groupCount);
      groupCard.appendChild(groupHeader);

      lessonsInSubject.forEach((lesson) => {
        const row = document.createElement("div");
        row.className = `lesson-row${lesson.completed ? " completed" : ""}`;

        const checkLabel = document.createElement("label");
        checkLabel.className = "lesson-check-area";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "lesson-checkbox";
        checkbox.checked = lesson.completed;
        checkbox.addEventListener("change", () => {
          lesson.completed = checkbox.checked;
          saveData();
          renderLessonsView();
        });

        const textWrap = document.createElement("div");
        textWrap.className = "lesson-text";

        const titleEl = document.createElement("p");
        titleEl.className = "lesson-title";
        titleEl.textContent = lesson.title;
        textWrap.appendChild(titleEl);

        const metaParts = [TERM_LABELS[lesson.term]];
        if (lesson.note) metaParts.push(lesson.note);
        const metaEl = document.createElement("p");
        metaEl.className = "lesson-meta-line";
        metaEl.textContent = metaParts.join(" • ");
        textWrap.appendChild(metaEl);

        checkLabel.appendChild(checkbox);
        checkLabel.appendChild(textWrap);

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "lesson-delete-btn";
        deleteBtn.setAttribute("aria-label", `Delete lesson ${lesson.title}`);
        deleteBtn.innerHTML = "&times;";
        deleteBtn.addEventListener("click", () => {
          student.lessons = student.lessons.filter((l) => l.id !== lesson.id);
          saveData();
          renderLessonsView();
          showToast("Lesson removed");
        });

        row.appendChild(checkLabel);
        row.appendChild(deleteBtn);
        groupCard.appendChild(row);
      });

      lessonsListEl.appendChild(groupCard);
    });
  }

  // -------------------- Data Formatting for template.docx --------------------
  function getExportFields(student, scopeValue) {
    const effectiveScope = scopeValue === "current" ? currentTerm : scopeValue;
    const scopedLessons = getTermLessons(student, effectiveScope);

    const bySubject = new Map();
    scopedLessons.forEach((l) => {
      if (!bySubject.has(l.subject)) bySubject.set(l.subject, []);
      bySubject.get(l.subject).push(l);
    });

    let lessonsBySubject = "";
    if (bySubject.size === 0) {
      lessonsBySubject = "No lessons recorded for this period.";
    } else {
      const blocks = [];
      bySubject.forEach((list, subj) => {
        const lines = [`${subj}:`];
        list.forEach((l) => {
          const mark = l.completed ? "[x]" : "[ ]";
          const notePart = l.note ? ` — ${l.note}` : "";
          const termPart = effectiveScope === "year" ? ` (${TERM_LABELS[l.term]})` : "";
          lines.push(`  ${mark} ${l.title}${termPart}${notePart}`);
        });
        blocks.push(lines.join("\n"));
      });
      lessonsBySubject = blocks.join("\n\n");
    }

    let termComments = "";
    if (effectiveScope === "year") {
      termComments = ["term1", "term2", "term3"]
        .map((t) => `${TERM_LABELS[t]}: ${student.termComments[t]?.trim() || "—"}`)
        .join("\n");
    } else {
      termComments = student.termComments[effectiveScope]?.trim() || "—";
    }

    return {
      name: student.name,
      age: formatAge(student.ageYears, student.ageMonths),
      period: TERM_LABELS[effectiveScope],
      lessons_by_subject: lessonsBySubject,
      term_comments: termComments
    };
  }

  // -------------------- Zero-Dependency .DOCX (ZIP + XML) Engine --------------------
  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function inflateRawBytes(compressedBytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Browser does not support DecompressionStream");
    }
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const outBuffer = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(outBuffer);
  }

  function readZipEntries(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);

    // Locate End of Central Directory (EOCD)
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error("Invalid .docx archive (EOCD not found)");
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder("utf-8");

    const entries = [];
    let ptr = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) {
        throw new Error("Invalid central directory header");
      }
      const flags = view.getUint16(ptr + 8, true);
      const method = view.getUint16(ptr + 10, true);
      const modTime = view.getUint16(ptr + 12, true);
      const modDate = view.getUint16(ptr + 14, true);
      const entryCrc = view.getUint32(ptr + 16, true);
      const compSize = view.getUint32(ptr + 20, true);
      const uncompSize = view.getUint32(ptr + 24, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);

      const nameBytes = bytes.slice(ptr + 46, ptr + 46 + nameLen);
      const name = decoder.decode(nameBytes);

      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = bytes.slice(dataStart, dataStart + compSize);

      entries.push({
        name,
        nameBytes,
        flags: flags & ~0x0008, // clear data-descriptor bit since we write exact sizes
        method,
        modTime,
        modDate,
        crc: entryCrc,
        compSize,
        uncompSize,
        compressedData
      });

      ptr += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  function buildZipBlob(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameLen = entry.nameBytes.length;

      // Local file header (30 bytes + name)
      const localHeader = new ArrayBuffer(30 + nameLen);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, entry.flags, true);
      lv.setUint16(8, entry.method, true);
      lv.setUint16(10, entry.modTime, true);
      lv.setUint16(12, entry.modDate, true);
      lv.setUint32(14, entry.crc, true);
      lv.setUint32(18, entry.compSize, true);
      lv.setUint32(22, entry.uncompSize, true);
      lv.setUint16(26, nameLen, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(localHeader, 30).set(entry.nameBytes);

      localParts.push(localHeader, entry.compressedData);

      // Central directory header (46 bytes + name)
      const cdHeader = new ArrayBuffer(46 + nameLen);
      const cv = new DataView(cdHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, entry.flags, true);
      cv.setUint16(10, entry.method, true);
      cv.setUint16(12, entry.modTime, true);
      cv.setUint16(14, entry.modDate, true);
      cv.setUint32(16, entry.crc, true);
      cv.setUint32(20, entry.compSize, true);
      cv.setUint32(24, entry.uncompSize, true);
      cv.setUint16(28, nameLen, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(cdHeader, 46).set(entry.nameBytes);

      centralParts.push(cdHeader);
      offset += 30 + nameLen + entry.compSize;
    }

    const cdStart = offset;
    const cdSize = centralParts.reduce((sum, buf) => sum + buf.byteLength, 0);

    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdStart, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  // Converts multiline text into safe WordprocessingML runs with <w:br/>
  function toWordXmlMultiline(value) {
    const lines = String(value).split(/\r?\n/);
    return lines
      .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
      .join("<w:br/>");
  }

  function injectPlaceholdersIntoDocumentXml(xmlString, fields) {
    // Rejoin placeholders if Word split "{{name}}" across adjacent <w:t> tags
    let normalizedXml = xmlString.replace(
      /\{\{([^}]*?)\}\}/g,
      (match) => `{{${match.replace(/<[^>]+>/g, "").replace(/^\{\{|\}\}$/g, "").trim()}}}`
    );

    const tokenMap = {
      "{{name}}": toWordXmlMultiline(fields.name),
      "{{age}}": toWordXmlMultiline(fields.age),
      "{{period}}": toWordXmlMultiline(fields.period),
      "{{lessons_by_subject}}": toWordXmlMultiline(fields.lessons_by_subject),
      "{{term_comments}}": toWordXmlMultiline(fields.term_comments)
    };

    Object.entries(tokenMap).forEach(([placeholder, replacementXml]) => {
      // Close the active <w:t>, insert formatted runs/breaks, and reopen <w:t>
      const wrapped = `</w:t>${replacementXml}<w:t xml:space="preserve">`;
      normalizedXml = normalizedXml.split(placeholder).join(wrapped);
    });

    return normalizedXml;
  }

  async function generateFilledDocxBlob(fields) {
    const response = await fetch("./template.docx", { cache: "no-cache" });
    if (!response.ok) {
      throw new Error("Could not load template.docx from root folder");
    }

    const buffer = await response.arrayBuffer();
    const entries = readZipEntries(buffer);
    const docEntry = entries.find((e) => e.name === "word/document.xml");
    if (!docEntry) {
      throw new Error("template.docx is missing word/document.xml");
    }

    const rawXmlBytes =
      docEntry.method === 0
        ? docEntry.compressedData
        : await inflateRawBytes(docEntry.compressedData);

    const xmlText = new TextDecoder("utf-8").decode(rawXmlBytes);
    const updatedXml = injectPlaceholdersIntoDocumentXml(xmlText, fields);
    const updatedBytes = new TextEncoder().encode(updatedXml);

    // Store updated word/document.xml uncompressed (method 0) inside the valid ZIP
    docEntry.method = 0;
    docEntry.compressedData = updatedBytes;
    docEntry.compSize = updatedBytes.length;
    docEntry.uncompSize = updatedBytes.length;
    docEntry.crc = crc32(updatedBytes);

    return buildZipBlob(entries);
  }

  // -------------------- Export Modal Controls --------------------
  function refreshTemplateModal() {
    const student = getActiveStudent();
    if (!student) return;
    const fields = getExportFields(student, templateScopeSelect.value);
    templatePreviewOutput.textContent = [
      `Name: ${fields.name}`,
      `Age: ${fields.age}`,
      `Period: ${fields.period}`,
      "",
      "Lessons by Subject:",
      fields.lessons_by_subject,
      "",
      "Term Comments:",
      fields.term_comments
    ].join("\n");
  }

  function openTemplateModal() {
    const student = getActiveStudent();
    if (!student) return;
    templateScopeSelect.value = "current";
    refreshTemplateModal();
    templateModal.hidden = false;
  }

  function closeTemplateModal() {
    templateModal.hidden = true;
  }

  // -------------------- JSON Backup & Restore --------------------
  function updateBackupIndicator() {
    const lastIso = localStorage.getItem(BACKUP_META_KEY);
    if (!lastIso) {
      lastBackupIndicatorEl.textContent = "Last Backup: Never";
      lastBackupIndicatorEl.classList.add("warning");
      return;
    }
    const lastDate = new Date(lastIso);
    if (Number.isNaN(lastDate.getTime())) {
      lastBackupIndicatorEl.textContent = "Last Backup: Never";
      lastBackupIndicatorEl.classList.add("warning");
      return;
    }
    const isOverdue = Date.now() - lastDate.getTime() >= SEVEN_DAYS_MS;
    const formatted = lastDate.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
    lastBackupIndicatorEl.textContent = `Last Backup: ${formatted}`;
    lastBackupIndicatorEl.classList.toggle("warning", isOverdue);
  }

  function exportJsonBackup() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const filename = `lessons-backup-${yyyy}-${mm}-${dd}.json`;

    const payload = {
      app: "Lesson Tracker",
      version: 2,
      exportedAt: now.toISOString(),
      students
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    localStorage.setItem(BACKUP_META_KEY, now.toISOString());
    updateBackupIndicator();
    showToast(`Exported ${filename}`);
  }

  function handleImportFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const rawStudents = Array.isArray(parsed) ? parsed : parsed && parsed.students;
        if (!Array.isArray(rawStudents)) {
          alert("Invalid backup file.");
          return;
        }
        const cleaned = sanitizeStudents(rawStudents);
        const ok = window.confirm(
          `Restore ${cleaned.length} student(s) from "${file.name}"? This overwrites current data.`
        );
        if (!ok) return;
        students = cleaned;
        saveData();
        renderStudentsView();
        showToast("Backup restored");
      } catch (err) {
        console.error(err);
        alert("Could not parse JSON backup file.");
      }
    };
    reader.readAsText(file);
  }

  // -------------------- Event Listeners --------------------
  addStudentForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = studentNameInput.value.trim();
    const ageYears = Math.max(0, parseInt(studentYearsInput.value, 10) || 0);
    const ageMonths = Math.max(0, Math.min(11, parseInt(studentMonthsInput.value, 10) || 0));
    if (!name) return;

    students.unshift({
      id: generateId("stu"),
      name,
      ageYears,
      ageMonths,
      termComments: { term1: "", term2: "", term3: "" },
      lessons: []
    });

    saveData();
    studentNameInput.value = "";
    studentYearsInput.value = "";
    studentMonthsInput.value = "0";
    renderStudentsView();
    showToast(`Added ${name}`);
  });

  backBtn.addEventListener("click", openStudentsView);

  deleteStudentBtn.addEventListener("click", () => {
    const student = getActiveStudent();
    if (!student) return;
    const ok = window.confirm(
      `Delete "${student.name}" and all ${student.lessons.length} lessons? This cannot be undone.`
    );
    if (!ok) return;
    students = students.filter((s) => s.id !== student.id);
    saveData();
    openStudentsView();
    showToast(`Deleted ${student.name}`);
  });

  termButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentTerm = btn.dataset.term || "term1";
      renderLessonsView();
    });
  });

  subjectFilterSelect.addEventListener("change", () => {
    currentSubject = subjectFilterSelect.value;
    renderLessonsView();
  });

  addLessonForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const student = getActiveStudent();
    if (!student) return;

    const subject = lessonSubjectInput.value.trim() || "General";
    const term = normalizeTerm(lessonTermSelect.value);
    const title = lessonTitleInput.value.trim();
    const note = lessonNoteInput.value.trim();
    if (!title) return;

    student.lessons.unshift({
      id: generateId("les"),
      subject,
      term,
      title,
      note,
      completed: false,
      createdAt: new Date().toISOString()
    });

    saveData();
    lessonTitleInput.value = "";
    lessonNoteInput.value = "";
    renderLessonsView();
    lessonTitleInput.focus();
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentStatusFilter = btn.dataset.filter || "all";
      updateStatusTabUI();
      renderLessonsView();
    });
  });

  termCommentInput.addEventListener("input", () => {
    const student = getActiveStudent();
    if (!student || currentTerm === "year") return;
    student.termComments[currentTerm] = termCommentInput.value;
    saveData();
  });

  openTemplateBtn.addEventListener("click", openTemplateModal);
  closeModalBtn.addEventListener("click", closeTemplateModal);
  modalBackdrop.addEventListener("click", closeTemplateModal);
  templateScopeSelect.addEventListener("change", refreshTemplateModal);

  copyFilledBtn.addEventListener("click", async () => {
    const text = templatePreviewOutput.textContent || "";
    try {
      await navigator.clipboard.writeText(text);
      showToast("Preview text copied");
    } catch {
      showToast("Select and copy from preview");
    }
  });

  downloadTemplateBtn.addEventListener("click", async () => {
    const student = getActiveStudent();
    if (!student) return;

    try {
      downloadTemplateBtn.disabled = true;
      downloadTemplateBtn.textContent = "Generating...";
      const fields = getExportFields(student, templateScopeSelect.value);
      const docxBlob = await generateFilledDocxBlob(fields);

      const safeSlug =
        student.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "student";
      const filename = `${safeSlug}-report.docx`;

      const url = URL.createObjectURL(docxBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error("DOCX export failed:", err);
      alert(
        "Could not generate .docx from template.docx. Make sure template.docx is in your root folder and refresh once online so it caches offline."
      );
    } finally {
      downloadTemplateBtn.disabled = false;
      downloadTemplateBtn.textContent = "Download .DOCX";
    }
  });

  exportBtn.addEventListener("click", exportJsonBackup);
  importFileInput.addEventListener("change", handleImportFile);

  function updateConnectionStatus() {
    offlineBadgeEl.textContent = navigator.onLine ? "Offline Ready" : "Offline Mode";
  }

  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("SW registration failed:", err);
      });
    });
  }

  loadData();
  updateConnectionStatus();
  renderStudentsView();
})();
