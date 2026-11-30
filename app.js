(() => {
  "use strict";

  const STORAGE_KEY = "lesson_tracker_students_v1";
  const BACKUP_META_KEY = "lesson_tracker_last_backup_v1";
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  // Application State
  let students = [];
  let activeStudentId = null;
  let currentFilter = "all"; // "all" | "todo" | "completed"
  let toastTimer = null;

  // DOM Elements
  const studentsView = document.getElementById("students-view");
  const lessonsView = document.getElementById("lessons-view");
  const globalStatsEl = document.getElementById("global-stats");
  const offlineBadgeEl = document.getElementById("offline-badge");

  const addStudentForm = document.getElementById("add-student-form");
  const studentNameInput = document.getElementById("student-name-input");
  const studentsListEl = document.getElementById("students-list");

  const lastBackupIndicatorEl = document.getElementById("last-backup-indicator");
  const exportBtn = document.getElementById("export-btn");
  const importFileInput = document.getElementById("import-file-input");

  const backBtn = document.getElementById("back-btn");
  const deleteStudentBtn = document.getElementById("delete-student-btn");
  const detailStudentNameEl = document.getElementById("detail-student-name");
  const detailStudentProgressEl = document.getElementById("detail-student-progress");

  const addLessonForm = document.getElementById("add-lesson-form");
  const lessonTitleInput = document.getElementById("lesson-title-input");
  const lessonNoteInput = document.getElementById("lesson-note-input");
  const lessonsListEl = document.getElementById("lessons-list");

  const tabButtons = document.querySelectorAll(".tab-btn");
  const countAllEl = document.getElementById("count-all");
  const countTodoEl = document.getElementById("count-todo");
  const countCompletedEl = document.getElementById("count-completed");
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

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        students = [];
        return;
      }
      const parsed = JSON.parse(raw);
      students = Array.isArray(parsed) ? sanitizeStudents(parsed) : [];
    } catch (err) {
      console.error("Failed to load data from localStorage:", err);
      students = [];
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
    } catch (err) {
      console.error("Failed to save data to localStorage:", err);
      showToast("Storage full or blocked on device");
    }
  }

  function sanitizeStudents(rawList) {
    return rawList
      .filter((item) => item && typeof item === "object" && typeof item.name === "string")
      .map((student) => ({
        id: typeof student.id === "string" ? student.id : generateId("stu"),
        name: student.name.trim(),
        lessons: Array.isArray(student.lessons)
          ? student.lessons
              .filter((l) => l && typeof l === "object" && typeof l.title === "string")
              .map((lesson) => ({
                id: typeof lesson.id === "string" ? lesson.id : generateId("les"),
                title: lesson.title.trim(),
                note: typeof lesson.note === "string" ? lesson.note.trim() : "",
                completed: Boolean(lesson.completed),
                createdAt:
                  typeof lesson.createdAt === "string"
                    ? lesson.createdAt
                    : new Date().toISOString()
              }))
          : []
      }));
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
    currentFilter = "all";
    updateFilterTabUI();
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
      const remaining = student.lessons.filter((l) => !l.completed).length;
      totalRemaining += remaining;
    });

    const studentLabel = totalStudents === 1 ? "Student" : "Students";
    globalStatsEl.textContent = `${totalStudents} ${studentLabel} • ${totalRemaining} Remaining`;

    studentsListEl.innerHTML = "";

    if (students.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No students yet. Add your first student above to start tracking lessons.";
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
      progressEl.textContent = `${completed} of ${total} completed`;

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

  // -------------------- View 2: Student Lessons --------------------
  function updateFilterTabUI() {
    tabButtons.forEach((btn) => {
      const isSelected = btn.dataset.filter === currentFilter;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-selected", String(isSelected));
    });
  }

  function renderLessonsView() {
    const student = getActiveStudent();
    if (!student) {
      openStudentsView();
      return;
    }

    detailStudentNameEl.textContent = student.name;

    const total = student.lessons.length;
    const completedCount = student.lessons.filter((l) => l.completed).length;
    const todoCount = total - completedCount;

    detailStudentProgressEl.textContent = `${completedCount} of ${total} completed`;
    countAllEl.textContent = String(total);
    countTodoEl.textContent = String(todoCount);
    countCompletedEl.textContent = String(completedCount);

    const filteredLessons = student.lessons.filter((lesson) => {
      if (currentFilter === "todo") return !lesson.completed;
      if (currentFilter === "completed") return lesson.completed;
      return true;
    });

    lessonsListEl.innerHTML = "";

    if (filteredLessons.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      if (total === 0) {
        empty.textContent = "No lessons yet. Add a lesson above to build this student's checklist.";
      } else if (currentFilter === "todo") {
        empty.textContent = "Nothing left to do — all lessons are completed!";
      } else {
        empty.textContent = "No completed lessons yet.";
      }
      lessonsListEl.appendChild(empty);
      return;
    }

    filteredLessons.forEach((lesson) => {
      const row = document.createElement("div");
      row.className = `lesson-row${lesson.completed ? " completed" : ""}`;
      row.setAttribute("role", "listitem");

      const checkLabel = document.createElement("label");
      checkLabel.className = "lesson-check-area";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "lesson-checkbox";
      checkbox.checked = lesson.completed;
      checkbox.setAttribute("aria-label", `Mark "${lesson.title}" as completed`);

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

      if (lesson.note) {
        const noteEl = document.createElement("p");
        noteEl.className = "lesson-note";
        noteEl.textContent = lesson.note;
        textWrap.appendChild(noteEl);
      }

      checkLabel.appendChild(checkbox);
      checkLabel.appendChild(textWrap);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "lesson-delete-btn";
      deleteBtn.setAttribute("aria-label", `Delete lesson "${lesson.title}"`);
      deleteBtn.innerHTML = "&times;";
      deleteBtn.addEventListener("click", () => {
        student.lessons = student.lessons.filter((l) => l.id !== lesson.id);
        saveData();
        renderLessonsView();
        showToast("Lesson removed");
      });

      row.appendChild(checkLabel);
      row.appendChild(deleteBtn);
      lessonsListEl.appendChild(row);
    });
  }

  // -------------------- Backup & Restore --------------------
  function updateBackupIndicator() {
    const lastBackupIso = localStorage.getItem(BACKUP_META_KEY);
    if (!lastBackupIso) {
      lastBackupIndicatorEl.textContent = "Last Backup: Never";
      lastBackupIndicatorEl.classList.add("warning");
      return;
    }

    const lastDate = new Date(lastBackupIso);
    if (Number.isNaN(lastDate.getTime())) {
      lastBackupIndicatorEl.textContent = "Last Backup: Never";
      lastBackupIndicatorEl.classList.add("warning");
      return;
    }

    const elapsedMs = Date.now() - lastDate.getTime();
    const isOverdue = elapsedMs >= SEVEN_DAYS_MS;
    const formattedDate = lastDate.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });

    lastBackupIndicatorEl.textContent = `Last Backup: ${formattedDate}`;
    lastBackupIndicatorEl.classList.toggle("warning", isOverdue);
  }

  function exportBackup() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const filename = `lessons-backup-${yyyy}-${mm}-${dd}.json`;

    const payload = {
      app: "Lesson Tracker",
      version: 1,
      exportedAt: now.toISOString(),
      students
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
          alert("Invalid backup file format. Please choose a valid Lesson Tracker JSON backup.");
          return;
        }

        const cleaned = sanitizeStudents(rawStudents);
        const confirmed = window.confirm(
          `Restore ${cleaned.length} student(s) from "${file.name}"?\n\nThis will overwrite all current data on this device.`
        );

        if (!confirmed) return;

        students = cleaned;
        saveData();
        renderStudentsView();
        showToast("Backup restored successfully");
      } catch (err) {
        console.error("Backup import failed:", err);
        alert("Could not read this JSON file. Please verify it is a valid backup.");
      }
    };
    reader.readAsText(file);
  }

  // -------------------- Event Listeners --------------------
  addStudentForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = studentNameInput.value.trim();
    if (!name) return;

    students.unshift({
      id: generateId("stu"),
      name,
      lessons: []
    });

    saveData();
    studentNameInput.value = "";
    renderStudentsView();
    showToast(`Added ${name}`);
  });

  backBtn.addEventListener("click", () => {
    openStudentsView();
  });

  deleteStudentBtn.addEventListener("click", () => {
    const student = getActiveStudent();
    if (!student) return;

    const confirmed = window.confirm(
      `Delete "${student.name}" and all ${student.lessons.length} of their lessons?\n\nThis cannot be undone.`
    );
    if (!confirmed) return;

    students = students.filter((s) => s.id !== student.id);
    saveData();
    openStudentsView();
    showToast(`Deleted ${student.name}`);
  });

  addLessonForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const student = getActiveStudent();
    if (!student) return;

    const title = lessonTitleInput.value.trim();
    const note = lessonNoteInput.value.trim();
    if (!title) return;

    student.lessons.unshift({
      id: generateId("les"),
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
      currentFilter = btn.dataset.filter || "all";
      updateFilterTabUI();
      renderLessonsView();
    });
  });

  exportBtn.addEventListener("click", exportBackup);
  importFileInput.addEventListener("change", handleImportFile);

  // Network status indicator
  function updateConnectionStatus() {
    if (navigator.onLine) {
      offlineBadgeEl.textContent = "Offline Ready";
    } else {
      offlineBadgeEl.textContent = "Offline Mode";
    }
  }

  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);

  // Register Service Worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("Service Worker registration failed:", err);
      });
    });
  }

  // Initialize App
  loadData();
  updateConnectionStatus();
  renderStudentsView();
})(); 
