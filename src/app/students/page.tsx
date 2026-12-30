
"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  GraduationCap,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  UserPlus,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
  Upload,
} from "lucide-react";

type Student = {
  StdID: string;
  StdName: string;
  StdBirthDate: string | null;
  StdMajor: string | null;
  StdClass: string | null;
  StdGPA: number | null;
  DepID: string | number | null;
};

type Department = {
  DepID: string | number;
  DepName: string;
};

const emptyForm = {
  StdID: "",
  StdName: "",
  StdBirthDate: "",
  StdMajor: "",
  StdClass: "",
  StdGPA: "",
  DepID: "",
};

// CSV parser: supports comma, semicolon, tab and quoted values.
function parseCSV(text: string): string[][] {
  const csv = text.replace(/^\uFEFF/, "");

  if (!csv.trim()) {
    throw new Error("The CSV file is empty.");
  }

  // Detect delimiter from the first line.
  let delimiter = ",";
  let quote = false;
  let comma = 0;
  let semicolon = 0;
  let tab = 0;

  const firstLine = csv.split(/\r?\n/)[0] ?? "";

  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];

    if (char === '"' && firstLine[i + 1] === '"' && quote) {
      i++;
    } else if (char === '"') {
      quote = !quote;
    } else if (!quote) {
      if (char === ",") comma++;
      if (char === ";") semicolon++;
      if (char === "\t") tab++;
    }
  }

  if (semicolon > comma && semicolon >= tab) {
    delimiter = ";";
  } else if (tab > comma && tab > semicolon) {
    delimiter = "\t";
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let insideQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    const next = csv[i + 1];

    if (char === '"' && insideQuotes && next === '"') {
      value += '"';
      i++;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === delimiter && !insideQuotes) {
      row.push(value.trim());
      value = "";
    } else if (
      (char === "\n" || char === "\r") &&
      !insideQuotes
    ) {
      if (char === "\r" && next === "\n") {
        i++;
      }

      row.push(value.trim());

      if (row.some((cell) => cell !== "")) {
        rows.push(row);
      }

      row = [];
      value = "";
    } else {
      value += char;
    }
  }

  if (insideQuotes) {
    throw new Error("Invalid CSV: unclosed quotation mark.");
  }

  row.push(value.trim());

  if (row.some((cell) => cell !== "")) {
    rows.push(row);
  }

  return rows;
}

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [departmentLoading, setDepartmentLoading] = useState(true);
  const [departmentError, setDepartmentError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState<string | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // CSV Import states
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");

  // Fetch all students, including records beyond the 1000-row limit.
  async function fetchStudents() {
    setLoading(true);
    setError("");

    try {
      const allStudents: Student[] = [];
      const pageSize = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("Student")
          .select(
            "StdID, StdName, StdBirthDate, StdMajor, StdClass, StdGPA, DepID"
          )
          .order("StdID", { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) throw error;

        const records = (data ?? []) as Student[];
        allStudents.push(...records);

        if (records.length < pageSize) break;

        from += pageSize;
      }

      setStudents(allStudents);
    } catch (err) {
      console.error("Fetch students error:", err);
      setStudents([]);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load student records."
      );
    } finally {
      setLoading(false);
    }
  }

  // Fetch departments for the form and CSV validation.
  async function fetchDepartments() {
    setDepartmentLoading(true);
    setDepartmentError("");

    try {
      const { data, error } = await supabase
        .from("Department")
        .select("DepID, DepName")
        .order("DepName", { ascending: true });

      if (error) throw error;

      setDepartments((data ?? []) as Department[]);

      if (!data || data.length === 0) {
        setDepartmentError("No departments found.");
      }
    } catch (err) {
      console.error("Fetch departments error:", err);
      setDepartments([]);

      setDepartmentError(
        err instanceof Error
          ? err.message
          : "Unable to load departments."
      );
    } finally {
      setDepartmentLoading(false);
    }
  }

  useEffect(() => {
    fetchStudents();
    fetchDepartments();
  }, []);

  async function refreshData() {
    await Promise.all([fetchStudents(), fetchDepartments()]);
  }

  // CSV IMPORT
  async function handleCSVImport(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    // Reset input so the same file can be selected again.
    event.target.value = "";

    if (!file) return;

    setSuccessMessage("");
    setImportError("");

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setImportError("Please select a valid .csv file.");
      return;
    }

    if (departments.length === 0) {
      setImportError(
        "No departments available. Please refresh the department list."
      );
      return;
    }

    setImporting(true);

    let insertedCount = 0;

    try {
      const text = await file.text();
      const rows = parseCSV(text);

      if (rows.length < 2) {
        throw new Error(
          "The CSV file must contain a header and at least one student record."
        );
      }

      const headers = rows[0].map((header) =>
        header.trim().replace(/^\uFEFF/, "")
      );

      const requiredHeaders = ["StdID", "StdName", "DepID"];

      for (const header of requiredHeaders) {
        if (!headers.includes(header)) {
          throw new Error(
            `Missing required CSV column: ${header}. Please check the header row.`
          );
        }
      }

      const allowedHeaders = [
        "StdID",
        "StdName",
        "StdBirthDate",
        "StdMajor",
        "StdClass",
        "StdGPA",
        "DepID",
      ];

      const unknownHeaders = headers.filter(
        (header) => !allowedHeaders.includes(header)
      );

      if (unknownHeaders.length > 0) {
        throw new Error(
          `Unknown CSV columns: ${unknownHeaders.join(", ")}`
        );
      }

      if (new Set(headers).size !== headers.length) {
        throw new Error("The CSV contains duplicate column headers.");
      }

      const getValue = (row: string[], column: string) => {
        const index = headers.indexOf(column);
        return index === -1 ? "" : (row[index] ?? "").trim();
      };

      const importedStudents: Student[] = [];
      const seenIDs = new Set<string>();

      // Validate every row before inserting anything.
      for (let i = 1; i < rows.length; i++) {
        const currentRow = rows[i];
        const lineNumber = i + 1;

        if (currentRow.length !== headers.length) {
          throw new Error(
            `CSV row ${lineNumber}: Expected ${headers.length} columns but found ${currentRow.length}.`
          );
        }

        const StdID = getValue(currentRow, "StdID");
        const StdName = getValue(currentRow, "StdName");
        const DepID = getValue(currentRow, "DepID");
        const birthDate = getValue(currentRow, "StdBirthDate");
        const major = getValue(currentRow, "StdMajor");
        const studentClass = getValue(currentRow, "StdClass");
        const gpaValue = getValue(currentRow, "StdGPA");

        if (!StdID || !StdName || !DepID) {
          throw new Error(
            `CSV row ${lineNumber}: Student ID, Full Name and Department ID are required.`
          );
        }

        if (seenIDs.has(StdID)) {
          throw new Error(
            `CSV row ${lineNumber}: Duplicate Student ID ${StdID} in the CSV file.`
          );
        }

        seenIDs.add(StdID);

        const selectedDepartment = departments.find(
          (department) => String(department.DepID) === DepID
        );

        if (!selectedDepartment) {
          throw new Error(
            `CSV row ${lineNumber}: Department ID ${DepID} does not exist in the Department table.`
          );
        }

        let gpa: number | null = null;

        if (gpaValue !== "") {
          gpa = Number(gpaValue);

          if (!Number.isFinite(gpa) || gpa < 0 || gpa > 4) {
            throw new Error(
              `CSV row ${lineNumber}: GPA must be a number between 0 and 4.`
            );
          }
        }

        if (birthDate) {
          const date = new Date(`${birthDate}T00:00:00`);

          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== birthDate
          ) {
            throw new Error(
              `CSV row ${lineNumber}: Date of Birth must use YYYY-MM-DD format.`
            );
          }
        }

        importedStudents.push({
          StdID,
          StdName,
          StdBirthDate: birthDate || null,
          StdMajor: major || null,
          StdClass: studentClass || null,
          StdGPA: gpa,
          DepID: selectedDepartment.DepID,
        });
      }

      if (importedStudents.length === 0) {
        throw new Error("No valid student records found.");
      }

      // Check whether any Student IDs already exist.
      const ids = importedStudents.map((student) => student.StdID);

      const { data: existingStudents, error: checkError } =
        await supabase
          .from("Student")
          .select("StdID")
          .in("StdID", ids);

      if (checkError) {
        throw new Error(
          `Unable to check existing Student IDs: ${checkError.message}`
        );
      }

      if (existingStudents && existingStudents.length > 0) {
        const duplicateIDs = existingStudents
          .map((student) => student.StdID)
          .join(", ");

        throw new Error(
          `These Student IDs already exist in the database: ${duplicateIDs}. Please use new IDs.`
        );
      }

      // Insert records in batches of 500.
      const batchSize = 500;

      for (
        let i = 0;
        i < importedStudents.length;
        i += batchSize
      ) {
        const batch = importedStudents.slice(i, i + batchSize);

        const { error: insertError } = await supabase
          .from("Student")
          .insert(batch);

        if (insertError) {
          throw new Error(
            `Supabase INSERT failed at batch ${Math.floor(i / batchSize) + 1}: ${insertError.message}`
          );
        }

        insertedCount += batch.length;
      }

      // Log activity. A logging failure should not undo successful imports.
      try {
        await logActivity({
          action: "Added",
          entityType: "Student",
          recordId: "CSV Import",
          description: `Imported ${insertedCount} students from ${file.name}`,
        });
      } catch (activityError) {
        console.error("Activity logging error:", activityError);
      }

      setSuccessMessage(
        `Successfully imported ${insertedCount.toLocaleString()} students from ${file.name}.`
      );

      await fetchStudents();
    } catch (err) {
      console.error("CSV import error:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Unable to import CSV file.";

      setImportError(
        insertedCount > 0
          ? `${message} ${insertedCount} records were already inserted.`
          : message
      );

      await fetchStudents();
    } finally {
      setImporting(false);
    }
  }

  // Search students.
  const filteredStudents = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return students;

    return students.filter((student) =>
      [
        student.StdID,
        student.StdName,
        student.StdMajor,
        student.StdClass,
        student.DepID,
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(keyword)
        )
    );
  }, [students, search]);

  function updateForm(
    field: keyof typeof emptyForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openAddForm() {
    setEditingStudent(null);
    setForm(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  function openEditForm(student: Student) {
    setEditingStudent(student.StdID);

    setForm({
      StdID: student.StdID,
      StdName: student.StdName,
      StdBirthDate: student.StdBirthDate ?? "",
      StdMajor: student.StdMajor ?? "",
      StdClass: student.StdClass ?? "",
      StdGPA: student.StdGPA?.toString() ?? "",
      DepID: String(student.DepID ?? ""),
    });

    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingStudent(null);
    setForm(emptyForm);
    setFormError("");
  }

  // Create or update student.
  async function handleSubmitStudent(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setFormError("");
    setSuccessMessage("");

    if (!form.StdID.trim() || !form.StdName.trim()) {
      setFormError("Student ID and Full Name are required.");
      return;
    }

    if (!form.DepID) {
      setFormError("Please select a Department.");
      return;
    }

    if (form.StdGPA !== "") {
      const gpa = Number(form.StdGPA);

      if (!Number.isFinite(gpa) || gpa < 0 || gpa > 4) {
        setFormError("GPA must be between 0 and 4.");
        return;
      }
    }

    const selectedDepartment = departments.find(
      (department) => String(department.DepID) === form.DepID
    );

    if (!selectedDepartment) {
      setFormError("The selected Department is invalid.");
      return;
    }

    const studentData = {
      StdID: form.StdID.trim(),
      StdName: form.StdName.trim(),
      StdBirthDate: form.StdBirthDate || null,
      StdMajor: form.StdMajor.trim() || null,
      StdClass: form.StdClass.trim() || null,
      StdGPA:
        form.StdGPA === "" ? null : Number(form.StdGPA),
      DepID: selectedDepartment.DepID,
    };

    setSaving(true);

    try {
      let submitError = null;

      if (editingStudent) {
        const { error } = await supabase
          .from("Student")
          .update(studentData)
          .eq("StdID", editingStudent);

        submitError = error;
      } else {
        const { error } = await supabase
          .from("Student")
          .insert([studentData]);

        submitError = error;
      }

      if (submitError) {
        setFormError(submitError.message);
        return;
      }

      const wasEditing = Boolean(editingStudent);

      await logActivity({
        action: wasEditing ? "Updated" : "Added",
        entityType: "Student",
        recordId: form.StdID.trim(),
        description: wasEditing
          ? `Updated student ${form.StdName.trim()}`
          : `Added student ${form.StdName.trim()}`,
      });

      closeForm();

      setSuccessMessage(
        wasEditing
          ? "Student updated successfully."
          : "Student created successfully."
      );

      await fetchStudents();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to save student information."
      );
    } finally {
      setSaving(false);
    }
  }

  // Delete student.
  async function handleDeleteStudent(studentId: string) {
    const confirmed = window.confirm(
      `Are you sure you want to delete student ${studentId}?`
    );

    if (!confirmed) return;

    setSuccessMessage("");

    const { error } = await supabase
      .from("Student")
      .delete()
      .eq("StdID", studentId);

    if (error) {
      window.alert(`Unable to delete student: ${error.message}`);
      return;
    }

    await logActivity({
      action: "Deleted",
      entityType: "Student",
      recordId: studentId,
      description: `Deleted student ${studentId}`,
    });

    setSuccessMessage("Student deleted successfully.");

    await fetchStudents();
  }

  return (
    <AppShell title="Students">
      <div className="min-h-screen min-w-0 bg-[#f6f8fb] p-4 sm:p-6 lg:p-8">
        <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-6">

          {/* Page Header */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold text-[#1f2e40] sm:text-2xl">
                Student Management
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage student academic records.
              </p>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2d6098]"
            >
              <Plus size={17} />
              Add Student
            </button>
          </section>

          {/* Success Message */}
          {successMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
            >
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0" />
                <span>{successMessage}</span>
              </div>

              <button
                type="button"
                onClick={() => setSuccessMessage("")}
                className="shrink-0 rounded-md p-1 hover:bg-green-100"
                aria-label="Dismiss message"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {/* CSV Import Error */}
          {importError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle size={18} className="mt-0.5 shrink-0" />

              <div className="min-w-0 flex-1 break-words">
                <p className="font-semibold">CSV Import Failed</p>
                <p className="mt-1">{importError}</p>
              </div>

              <button
                type="button"
                onClick={() => setImportError("")}
                className="shrink-0 rounded-md p-1 hover:bg-red-100"
                aria-label="Dismiss import error"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {/* Statistics */}
          <section className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Total Students
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error ? "—" : students.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <GraduationCap size={23} />
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-[#6e7d91]">
                    Matching Records
                  </p>

                  {loading ? (
                    <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-[#e3e8f0]" />
                  ) : (
                    <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                      {error ? "—" : filteredStudents.length.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="shrink-0 rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <Search size={23} />
                </div>
              </div>
            </div>
          </section>

          {/* Student Table */}
          <section className="w-full min-w-0 overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">

            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8f0] p-4 sm:p-5">
              <div className="min-w-0">
                <h3 className="font-semibold text-[#1f2e40]">
                  Student Records
                </h3>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Browse and manage student information.
                </p>
              </div>

              <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">

                {/* Search */}
                <div className="relative min-w-0 flex-1 sm:w-72">
                  <Search
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8a98a9]"
                  />

                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name, ID, major..."
                    aria-label="Search students"
                    className="h-10 w-full min-w-0 rounded-lg border border-[#dce3ec] pl-10 pr-3 text-sm text-[#1f2e40] outline-none transition-colors focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10"
                  />
                </div>

                {/* Hidden CSV Input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCSVImport}
                  className="hidden"
                />

                {/* Import CSV */}
                <button
                  type="button"
                  onClick={() => {
                    setImportError("");
                    fileInputRef.current?.click();
                  }}
                  disabled={importing || loading || departmentLoading}
                  title="Import students from CSV"
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[#dce3ec] bg-white px-3 text-sm font-medium text-[#526276] transition-colors hover:border-[#3670b0] hover:bg-[#edf4fc] hover:text-[#3670b0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {importing ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Upload size={16} />
                  )}

                  <span>
                    {importing ? "Importing..." : "Import CSV"}
                  </span>
                </button>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={refreshData}
                  disabled={loading || departmentLoading || importing}
                  title="Refresh records"
                  aria-label="Refresh student records"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dce3ec] bg-white text-[#526276] transition-colors hover:border-[#3670b0] hover:bg-[#edf4fc] hover:text-[#3670b0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    size={17}
                    className={
                      loading || departmentLoading ? "animate-spin" : ""
                    }
                  />
                </button>
              </div>
            </div>

            {/* Student Loading Error */}
            {error && (
              <div
                role="alert"
                className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:m-5"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <div className="min-w-0 break-words">
                  <p className="font-semibold">
                    Unable to load student records
                  </p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}

            {/* Table */}
            <div
              className="w-full min-w-0 max-w-full overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Student records table"
            >
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase tracking-wide text-[#6e7d91]">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Student ID
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Full Name
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Date of Birth
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Major
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Class
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      GPA
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 font-semibold">
                      Department ID
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 text-center font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#edf0f4]">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-16">
                        <div className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]">
                          <Loader2
                            size={28}
                            className="animate-spin text-[#3670b0]"
                          />
                          <p className="text-sm font-medium">
                            Loading student records...
                          </p>
                          <p className="text-xs">Please wait a moment.</p>
                        </div>
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-14">
                        <div className="flex flex-col items-center justify-center gap-3 text-[#6e7d91]">
                          <AlertCircle size={28} className="text-red-400" />
                          <p className="text-sm">
                            Unable to display student records.
                          </p>
                          <button
                            type="button"
                            onClick={refreshData}
                            className="text-sm font-medium text-[#3670b0] hover:underline"
                          >
                            Try again
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-16">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <div className="rounded-full bg-[#f1f5f9] p-4 text-[#8a98a9]">
                            {students.length === 0 ? (
                              <GraduationCap size={28} />
                            ) : (
                              <Search size={28} />
                            )}
                          </div>

                          <p className="font-medium text-[#34465c]">
                            {students.length === 0
                              ? "No student records found."
                              : "No matching students."}
                          </p>

                          <p className="text-sm text-[#6e7d91]">
                            {students.length === 0
                              ? "Add a student to get started."
                              : "Try searching with a different keyword."}
                          </p>

                          {search.trim() && (
                            <button
                              type="button"
                              onClick={() => setSearch("")}
                              className="text-sm font-medium text-[#3670b0] hover:underline"
                            >
                              Clear search
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => (
                      <tr
                        key={student.StdID}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#3670b0]">
                          {student.StdID}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#1f2e40]">
                          {student.StdName}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {student.StdBirthDate
                            ? new Date(student.StdBirthDate).toLocaleDateString("en-GB")
                            : "—"}
                        </td>
                        <td className="px-5 py-4 text-[#526276]">
                          {student.StdMajor || "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {student.StdClass || "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {student.StdGPA ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-[#526276]">
                          {student.DepID ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(student)}
                              className="rounded-lg p-2 text-[#3670b0] transition-colors hover:bg-[#edf4fc]"
                              aria-label="Edit student"
                              title="Edit student"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(student.StdID)}
                              className="rounded-lg p-2 text-red-500 transition-colors hover:bg-red-50"
                              aria-label="Delete student"
                              title="Delete student"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e3e8f0] px-5 py-4 text-sm text-[#6e7d91]">
              <span>
                {loading
                  ? "Loading records..."
                  : error
                    ? "Records unavailable"
                    : `Showing ${filteredStudents.length.toLocaleString()} of ${students.length.toLocaleString()} student records`}
              </span>

              <span className="text-xs text-[#8a98a9] xl:hidden">
                Scroll horizontally to view all columns.
              </span>
            </div>
          </section>
        </div>

        {/* Add / Edit Student Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132f4d]/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-modal-title"
              className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 border-b border-[#e3e8f0] px-4 py-5 sm:px-6">
                <div className="min-w-0">
                  <h3
                    id="student-modal-title"
                    className="text-lg font-semibold text-[#1f2e40]"
                  >
                    {editingStudent ? "Edit Student" : "Add New Student"}
                  </h3>
                  <p className="mt-1 text-sm text-[#6e7d91]">
                    {editingStudent
                      ? "Update the student's academic information."
                      : "Enter the student's academic information."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="shrink-0 rounded-lg p-2 text-[#6e7d91] hover:bg-[#f1f4f8] disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmitStudent}
                className="space-y-5 p-4 sm:p-6"
              >
                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span className="min-w-0 break-words">{formError}</span>
                  </div>
                )}

                {/* Personal Information */}
                <div>
                  <h4 className="mb-4 text-sm font-semibold text-[#3670b0]">
                    Personal Information
                  </h4>

                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Student ID *
                      </span>
                      <input
                        required
                        disabled={saving || Boolean(editingStudent)}
                        value={form.StdID}
                        onChange={(e) => updateForm("StdID", e.target.value)}
                        placeholder="Enter student ID"
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Full Name *
                      </span>
                      <input
                        required
                        disabled={saving}
                        value={form.StdName}
                        onChange={(e) => updateForm("StdName", e.target.value)}
                        placeholder="Enter full name"
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Date of Birth
                      </span>
                      <input
                        type="date"
                        disabled={saving}
                        value={form.StdBirthDate}
                        onChange={(e) => updateForm("StdBirthDate", e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Major
                      </span>
                      <input
                        disabled={saving}
                        value={form.StdMajor}
                        onChange={(e) => updateForm("StdMajor", e.target.value)}
                        placeholder="Enter major"
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>
                  </div>
                </div>

                {/* Academic Information */}
                <div className="border-t border-[#edf0f4] pt-5">
                  <h4 className="mb-4 text-sm font-semibold text-[#3670b0]">
                    Academic Information
                  </h4>

                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Class
                      </span>
                      <input
                        disabled={saving}
                        value={form.StdClass}
                        onChange={(e) => updateForm("StdClass", e.target.value)}
                        placeholder="Enter class"
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <label className="block min-w-0 space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        GPA
                      </span>
                      <input
                        type="number"
                        min="0"
                        max="4"
                        step="0.01"
                        disabled={saving}
                        value={form.StdGPA}
                        onChange={(e) => updateForm("StdGPA", e.target.value)}
                        placeholder="0.00 – 4.00"
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <div className="min-w-0 space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="student-department"
                        className="text-sm font-medium text-[#34465c]"
                      >
                        Department *
                      </label>

                      <select
                        id="student-department"
                        required
                        value={form.DepID}
                        onChange={(e) => updateForm("DepID", e.target.value)}
                        disabled={
                          saving ||
                          departmentLoading ||
                          departments.length === 0
                        }
                        className="w-full min-w-0 rounded-lg border border-[#dce3ec] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10 disabled:cursor-not-allowed disabled:bg-[#f8fafc]"
                      >
                        <option value="">
                          {departmentLoading
                            ? "Loading departments..."
                            : departments.length === 0
                              ? "No departments available"
                              : "Select department"}
                        </option>

                        {departments.map((department) => (
                          <option
                            key={String(department.DepID)}
                            value={String(department.DepID)}
                          >
                            {department.DepName} ({department.DepID})
                          </option>
                        ))}
                      </select>

                      {departmentError && (
                        <p className="mt-2 break-words text-xs text-red-600">
                          {departmentError}
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={fetchDepartments}
                        disabled={saving || departmentLoading}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#3670b0] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <RefreshCw
                          size={12}
                          className={departmentLoading ? "animate-spin" : ""}
                        />
                        Refresh department list
                      </button>
                    </div>
                  </div>
                </div>

                {/* Form Actions */}
                <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf0f4] pt-5">
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={saving}
                    className="rounded-lg border border-[#dce3ec] px-5 py-2.5 text-sm font-medium text-[#526276] transition-colors hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      departmentLoading ||
                      departments.length === 0
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2d6098] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : editingStudent ? (
                      <Pencil size={16} />
                    ) : (
                      <UserPlus size={16} />
                    )}

                    {saving
                      ? "Saving..."
                      : editingStudent
                        ? "Save Changes"
                        : "Create Student"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
