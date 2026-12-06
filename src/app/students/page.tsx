
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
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

  // Fetch students
  async function fetchStudents() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("Student")
      .select(
        "StdID, StdName, StdBirthDate, StdMajor, StdClass, StdGPA, DepID"
      )
      .order("StdID", { ascending: true });

    if (error) {
      setError(error.message);
      setStudents([]);
    } else {
      setStudents((data ?? []) as Student[]);
    }

    setLoading(false);
  }

  // Fetch departments
  async function fetchDepartments() {
    setDepartmentLoading(true);
    setDepartmentError("");

    const { data, error } = await supabase
      .from("Department")
      .select("DepID, DepName")
      .order("DepName", { ascending: true });

    if (error) {
      setDepartments([]);
      setDepartmentError(error.message);
    } else {
      setDepartments((data ?? []) as Department[]);

      if (!data || data.length === 0) {
        setDepartmentError("No departments found.");
      }
    }

    setDepartmentLoading(false);
  }

  useEffect(() => {
    fetchStudents();
    fetchDepartments();
  }, []);

  // Search students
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

  // Update form fields
  function updateForm(
    field: keyof typeof emptyForm,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // Open Add Student form
  function openAddForm() {
    setEditingStudent(null);
    setForm(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  // Open Edit Student form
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

  // Close form
  function closeForm() {
    setShowForm(false);
    setEditingStudent(null);
    setForm(emptyForm);
    setFormError("");
  }

  // Create or Update Student
  async function handleSubmitStudent(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setFormError("");
    setSuccessMessage("");

    // Validate required fields
    if (!form.StdID.trim() || !form.StdName.trim()) {
      setFormError("Student ID and Full Name are required.");
      return;
    }

    if (!form.DepID) {
      setFormError("Please select a Department.");
      return;
    }

    // Validate GPA
    if (form.StdGPA !== "") {
      const gpa = Number(form.StdGPA);

      if (!Number.isFinite(gpa) || gpa < 0 || gpa > 4) {
        setFormError("GPA must be a valid number between 0 and 4.");
        return;
      }
    }

    // Find selected department
    const selectedDepartment = departments.find(
      (department) => String(department.DepID) === form.DepID
    );

    if (!selectedDepartment) {
      setFormError(
        "The selected Department is invalid. Please refresh the department list."
      );
      return;
    }

    const studentData = {
      StdName: form.StdName.trim(),
      StdBirthDate: form.StdBirthDate || null,
      StdMajor: form.StdMajor.trim() || null,
      StdClass: form.StdClass.trim() || null,
      StdGPA: form.StdGPA === "" ? null : Number(form.StdGPA),
      DepID: selectedDepartment.DepID,
    };

    setSaving(true);

    let submitError = null;

    if (editingStudent) {
      // Update existing student
      const { error } = await supabase
        .from("Student")
        .update(studentData)
        .eq("StdID", editingStudent);

      submitError = error;
    } else {
      // Create new student
      const { error } = await supabase
        .from("Student")
        .insert([
          {
            StdID: form.StdID.trim(),
            ...studentData,
          },
        ]);

      submitError = error;
    }

    if (submitError) {
      setSaving(false);
      setFormError(submitError.message);
      return;
    }

    // Save activity history
    const wasEditing = Boolean(editingStudent);

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Student",
      recordId: wasEditing ? editingStudent! : form.StdID.trim(),
      description: wasEditing
        ? `Updated student ${form.StdName.trim()}`
        : `Added student ${form.StdName.trim()}`,
    });

    setSaving(false);

    closeForm();

    setSuccessMessage(
      wasEditing
        ? "Student updated successfully."
        : "Student created successfully."
    );

    await fetchStudents();
  }

  // Delete Student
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
      window.alert(
        `Unable to delete student: ${error.message}`
      );
      return;
    }

    // Save activity history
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
      <div className="min-h-screen bg-[#f6f8fb] p-8">
        <div className="mx-auto max-w-[1400px] space-y-6">

          {/* Page Header */}
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold text-[#1f2e40]">
                Student Management
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage student academic records.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  fetchStudents();
                  fetchDepartments();
                }}
                disabled={loading || departmentLoading}
                className="inline-flex items-center gap-2 rounded-lg border border-[#dce3ec] bg-white px-4 py-2.5 text-sm font-medium text-[#34465c] hover:bg-[#f8fafc] disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={
                    loading || departmentLoading
                      ? "animate-spin"
                      : ""
                  }
                />
                Refresh
              </button>

              <button
                onClick={openAddForm}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2d6098]"
              >
                <Plus size={17} />
                Add New Student
              </button>
            </div>
          </section>

          {/* Success Message */}
          {successMessage && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              {successMessage}
            </div>
          )}

          {/* Statistics */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-[#6e7d91]">
                    Total Students
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                    {loading ? "—" : students.length}
                  </p>
                </div>

                <div className="rounded-lg bg-[#edf4fc] p-3 text-[#3670b0]">
                  <GraduationCap size={23} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
              <p className="text-sm text-[#6e7d91]">
                Matching Records
              </p>
              <p className="mt-2 text-3xl font-semibold text-[#1f2e40]">
                {loading ? "—" : filteredStudents.length}
              </p>
            </div>
          </section>

          {/* Student Table */}
          <section className="overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e8f0] p-5">
              <div>
                <h3 className="font-semibold text-[#1f2e40]">
                  Student Records
                </h3>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Student information retrieved from Supabase.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a98a9]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name, ID, major..."
                  className="w-full rounded-lg border border-[#dce3ec] py-2.5 pl-10 pr-4 text-sm text-[#1f2e40] outline-none focus:border-[#3670b0] focus:ring-2 focus:ring-[#3670b0]/10"
                />
              </div>
            </div>

            {error && (
              <div className="m-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Unable to load student records
                  </p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f8fafc] text-xs uppercase tracking-wide text-[#6e7d91]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Student ID</th>
                    <th className="px-5 py-4 font-semibold">Full Name</th>
                    <th className="px-5 py-4 font-semibold">Date of Birth</th>
                    <th className="px-5 py-4 font-semibold">Major</th>
                    <th className="px-5 py-4 font-semibold">Class</th>
                    <th className="px-5 py-4 font-semibold">GPA</th>
                    <th className="px-5 py-4 font-semibold">Department ID</th>
                    <th className="px-5 py-4 text-center font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#edf0f4]">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        Loading student records...
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        Please check your Supabase connection and refresh.
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-5 py-12 text-center text-[#6e7d91]"
                      >
                        {students.length === 0
                          ? "No student records found."
                          : "No students match your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => (
                      <tr
                        key={student.StdID}
                        className="transition-colors hover:bg-[#f8fafc]"
                      >
                        <td className="px-5 py-4 font-medium text-[#3670b0]">
                          {student.StdID}
                        </td>

                        <td className="px-5 py-4 font-medium text-[#1f2e40]">
                          {student.StdName}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {student.StdBirthDate
                            ? new Date(
                                student.StdBirthDate
                              ).toLocaleDateString("en-GB")
                            : "—"}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {student.StdMajor || "—"}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {student.StdClass || "—"}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {student.StdGPA ?? "—"}
                        </td>

                        <td className="px-5 py-4 text-[#526276]">
                          {student.DepID ?? "—"}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(student)}
                              className="rounded-lg p-2 text-[#3670b0] hover:bg-[#edf4fc]"
                              aria-label="Edit student"
                              title="Edit student"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteStudent(student.StdID)
                              }
                              className="rounded-lg p-2 text-red-500 hover:bg-red-50"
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

            <div className="border-t border-[#e3e8f0] px-5 py-4 text-sm text-[#6e7d91]">
              Showing {loading ? 0 : filteredStudents.length} of{" "}
              {loading ? 0 : students.length} student records
            </div>
          </section>
        </div>

        {/* Add / Edit Student Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132f4d]/40 p-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">

              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-5">
                <div>
                  <h3 className="text-lg font-semibold text-[#1f2e40]">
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
                  className="rounded-lg p-2 text-[#6e7d91] hover:bg-[#f1f4f8]"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmitStudent}
                className="space-y-5 p-6"
              >
                {formError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Personal Information */}
                <div>
                  <h4 className="mb-4 text-sm font-semibold text-[#3670b0]">
                    Personal Information
                  </h4>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Student ID *
                      </span>

                      <input
                        required
                        disabled={Boolean(editingStudent)}
                        value={form.StdID}
                        onChange={(e) =>
                          updateForm("StdID", e.target.value)
                        }
                        placeholder="Enter student ID"
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:cursor-not-allowed disabled:bg-[#f1f4f8]"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Full Name *
                      </span>

                      <input
                        required
                        value={form.StdName}
                        onChange={(e) =>
                          updateForm("StdName", e.target.value)
                        }
                        placeholder="Enter full name"
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Date of Birth
                      </span>

                      <input
                        type="date"
                        value={form.StdBirthDate}
                        onChange={(e) =>
                          updateForm("StdBirthDate", e.target.value)
                        }
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Major
                      </span>

                      <input
                        value={form.StdMajor}
                        onChange={(e) =>
                          updateForm("StdMajor", e.target.value)
                        }
                        placeholder="Enter major"
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                      />
                    </label>
                  </div>
                </div>

                {/* Academic Information */}
                <div className="border-t border-[#edf0f4] pt-5">
                  <h4 className="mb-4 text-sm font-semibold text-[#3670b0]">
                    Academic Information
                  </h4>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        Class
                      </span>

                      <input
                        value={form.StdClass}
                        onChange={(e) =>
                          updateForm("StdClass", e.target.value)
                        }
                        placeholder="Enter class"
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[#34465c]">
                        GPA
                      </span>

                      <input
                        type="number"
                        min="0"
                        max="4"
                        step="0.01"
                        value={form.StdGPA}
                        onChange={(e) =>
                          updateForm("StdGPA", e.target.value)
                        }
                        placeholder="0.00 – 4.00"
                        className="w-full rounded-lg border border-[#dce3ec] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                      />
                    </label>

                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="text-sm font-medium text-[#34465c]">
                        Department *
                      </span>

                      <select
                        required
                        value={form.DepID}
                        onChange={(e) =>
                          updateForm("DepID", e.target.value)
                        }
                        disabled={
                          departmentLoading || departments.length === 0
                        }
                        className="w-full rounded-lg border border-[#dce3ec] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:cursor-not-allowed disabled:bg-[#f8fafc]"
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
                        <p className="mt-2 text-xs text-red-600">
                          {departmentError}
                        </p>
                      )}

                      {!departmentError && !departmentLoading && (
                        <button
                          type="button"
                          onClick={fetchDepartments}
                          className="mt-2 text-xs font-medium text-[#3670b0] hover:underline"
                        >
                          Refresh department list
                        </button>
                      )}
                    </label>
                  </div>
                </div>

                {/* Form Actions */}
                <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf0f4] pt-5">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="rounded-lg border border-[#dce3ec] px-5 py-2.5 text-sm font-medium text-[#526276] hover:bg-[#f8fafc]"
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
                    className="inline-flex items-center gap-2 rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2d6098] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <UserPlus size={16} />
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
