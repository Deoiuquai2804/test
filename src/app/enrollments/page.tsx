
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  ClipboardList,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  Pencil,
  Trash2,
} from "lucide-react";

type Student = {
  StdID: string;
  StdName: string;
};

type Offering = {
  OfferNo: string;
  CrsNo: string;
  OffSemester: string;
  OffYear: number;
};

type Course = {
  CrsNo: string;
  CrsTitle: string;
};

type Enrollment = {
  OfferNo: string;
  StdID: string;
  EnrGrade: number | null;
  Student?: Student | null;
  Offering?: Offering | null;
  Course?: Course | null;
};

type EnrollmentForm = {
  OfferNo: string;
  StdID: string;
  EnrGrade: string;
};

const emptyForm: EnrollmentForm = {
  OfferNo: "",
  StdID: "",
  EnrGrade: "",
};

// Fetch all Enrollment records in batches of 1,000
async function fetchAllEnrollments(): Promise<Enrollment[]> {
  const pageSize = 1000;
  let from = 0;
  const allData: Enrollment[] = [];

  while (true) {
    const { data, error } = await supabase
      .from("Enrollment")
      .select("OfferNo, StdID, EnrGrade")
      .order("OfferNo", { ascending: true })
      .order("StdID", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as Enrollment[];
    allData.push(...rows);

    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return allData;
}

export default function EnrollmentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingEnrollment, setEditingEnrollment] = useState<{
    OfferNo: string;
    StdID: string;
  } | null>(null);
  const [form, setForm] = useState<EnrollmentForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        enrollmentRows,
        studentResult,
        offeringResult,
        courseResult,
      ] = await Promise.all([
        fetchAllEnrollments(),
        supabase
          .from("Student")
          .select("StdID, StdName")
          .order("StdName", { ascending: true }),
        supabase
          .from("Offering")
          .select("OfferNo, CrsNo, OffSemester, OffYear")
          .order("OfferNo", { ascending: true }),
        supabase
          .from("Course")
          .select("CrsNo, CrsTitle")
          .order("CrsTitle", { ascending: true }),
      ]);

      const errors = [
        studentResult.error?.message,
        offeringResult.error?.message,
        courseResult.error?.message,
      ].filter(Boolean);

      if (errors.length > 0) {
        setError(errors.join(" | "));
      }

      const studentRows = (studentResult.data ?? []) as Student[];
      const offeringRows = (offeringResult.data ?? []) as Offering[];
      const courseRows = (courseResult.data ?? []) as Course[];

      const rowsWithRelations = enrollmentRows.map((enrollment) => {
        const offering =
          offeringRows.find(
            (item) => item.OfferNo === enrollment.OfferNo,
          ) ?? null;

        return {
          ...enrollment,
          Student:
            studentRows.find((item) => item.StdID === enrollment.StdID) ?? null,
          Offering: offering,
          Course: offering
            ? courseRows.find((item) => item.CrsNo === offering.CrsNo) ?? null
            : null,
        };
      });

      setEnrollments(rowsWithRelations);
      setStudents(studentRows);
      setOfferings(offeringRows);
      setCourses(courseRows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load enrollment data.",
      );
      setEnrollments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredEnrollments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return enrollments;

    return enrollments.filter((enrollment) => {
      const studentName = enrollment.Student?.StdName ?? "";
      const courseTitle = enrollment.Course?.CrsTitle ?? "";
      const courseNo = enrollment.Offering?.CrsNo ?? "";

      return (
        enrollment.StdID.toLowerCase().includes(keyword) ||
        studentName.toLowerCase().includes(keyword) ||
        enrollment.OfferNo.toLowerCase().includes(keyword) ||
        courseNo.toLowerCase().includes(keyword) ||
        courseTitle.toLowerCase().includes(keyword) ||
        String(enrollment.EnrGrade ?? "").includes(keyword)
      );
    });
  }, [enrollments, search]);

  const openAddForm = () => {
    setEditingEnrollment(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (enrollment: Enrollment) => {
    setEditingEnrollment({
      OfferNo: enrollment.OfferNo,
      StdID: enrollment.StdID,
    });

    setForm({
      OfferNo: enrollment.OfferNo,
      StdID: enrollment.StdID,
      EnrGrade:
        enrollment.EnrGrade === null ? "" : String(enrollment.EnrGrade),
    });

    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingEnrollment(null);
    setForm(emptyForm);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    if (!form.OfferNo || !form.StdID) {
      setFormError("Please select both a student and an offering.");
      return;
    }

    let grade: number | null = null;

    if (form.EnrGrade.trim() !== "") {
      grade = Number(form.EnrGrade);

      if (!Number.isFinite(grade) || grade < 0 || grade > 4) {
        setFormError("Grade must be between 0 and 4.");
        return;
      }
    }

    const wasEditing = editingEnrollment !== null;
    const activityRecordId = wasEditing
      ? `${editingEnrollment.OfferNo} - ${editingEnrollment.StdID}`
      : `${form.OfferNo} - ${form.StdID}`;

    setSaving(true);

    const result = wasEditing
      ? await supabase
          .from("Enrollment")
          .update({ EnrGrade: grade })
          .eq("OfferNo", editingEnrollment!.OfferNo)
          .eq("StdID", editingEnrollment!.StdID)
      : await supabase.from("Enrollment").insert([
          {
            OfferNo: form.OfferNo,
            StdID: form.StdID,
            EnrGrade: grade,
          },
        ]);

    setSaving(false);

    if (result.error) {
      setFormError(result.error.message);
      return;
    }

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Enrollment",
      recordId: activityRecordId,
      description: wasEditing
        ? `Updated enrollment grade for student ${editingEnrollment!.StdID} in offering ${editingEnrollment!.OfferNo}`
        : `Enrolled student ${form.StdID} in offering ${form.OfferNo}`,
    });

    setSuccessMessage(
      wasEditing
        ? "Enrollment grade updated successfully."
        : "Student enrolled successfully.",
    );

    setShowForm(false);
    setEditingEnrollment(null);
    setForm(emptyForm);
    await fetchData();
  };

  const handleDelete = async (enrollment: Enrollment) => {
    const confirmed = window.confirm(
      `Remove student "${enrollment.StdID}" from offering "${enrollment.OfferNo}"?`,
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    const { error: deleteError } = await supabase
      .from("Enrollment")
      .delete()
      .eq("OfferNo", enrollment.OfferNo)
      .eq("StdID", enrollment.StdID);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await logActivity({
      action: "Deleted",
      entityType: "Enrollment",
      recordId: `${enrollment.OfferNo} - ${enrollment.StdID}`,
      description: `Removed student ${enrollment.StdID} from offering ${enrollment.OfferNo}`,
    });

    setSuccessMessage("Enrollment deleted successfully.");
    await fetchData();
  };

  return (
    <AppShell title="Enrollments">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#1f2e40]">
              Enrollment Management
            </h1>
            <p className="mt-1 text-sm text-[#6e7d91]">
              Manage student course registrations and grades.
            </p>
          </div>

          <button
            onClick={openAddForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098]"
          >
            <Plus size={18} />
            Add Enrollment
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Total Enrollments</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {enrollments.length.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <ClipboardList size={22} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Matching Enrollments</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {filteredEnrollments.length.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <Search size={22} />
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {successMessage}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-[#e3e8f0] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#e3e8f0] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-[#1f2e40]">
                Enrollment List
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View students registered in each course offering.
              </p>
            </div>

            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1 sm:w-72">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a97a8]"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search enrollments..."
                  className="w-full rounded-lg border border-[#e3e8f0] py-2.5 pl-9 pr-3 text-sm text-[#1f2e40] outline-none transition focus:border-[#3670b0]"
                />
              </div>

              <button
                onClick={fetchData}
                disabled={loading}
                title="Refresh"
                className="rounded-lg border border-[#e3e8f0] px-3 text-[#6e7d91] transition hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={17}
                  className={loading ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-[#f8fafc] text-xs uppercase text-[#6e7d91]">
                <tr>
                  <th className="px-5 py-4 font-semibold">Student ID</th>
                  <th className="px-5 py-4 font-semibold">Student Name</th>
                  <th className="px-5 py-4 font-semibold">Offering ID</th>
                  <th className="px-5 py-4 font-semibold">Course</th>
                  <th className="px-5 py-4 font-semibold">Semester</th>
                  <th className="px-5 py-4 font-semibold">Grade</th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf0f4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      Loading enrollments...
                    </td>
                  </tr>
                ) : filteredEnrollments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      No enrollments found.
                    </td>
                  </tr>
                ) : (
                  filteredEnrollments.map((enrollment) => (
                    <tr
                      key={`${enrollment.OfferNo}-${enrollment.StdID}`}
                      className="transition hover:bg-[#f8fafc]"
                    >
                      <td className="px-5 py-4 font-medium text-[#3670b0]">
                        {enrollment.StdID}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#1f2e40]">
                        {enrollment.Student?.StdName ?? "—"}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {enrollment.OfferNo}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#1f2e40]">
                          {enrollment.Course?.CrsTitle ??
                            enrollment.Offering?.CrsNo ??
                            "—"}
                        </p>
                        <p className="mt-1 text-xs text-[#8a97a8]">
                          {enrollment.Offering?.CrsNo ?? ""}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {enrollment.Offering
                          ? `${enrollment.Offering.OffSemester} ${enrollment.Offering.OffYear}`
                          : "—"}
                      </td>
                      <td className="px-5 py-4">
                        {enrollment.EnrGrade === null ? (
                          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">
                            Not graded
                          </span>
                        ) : (
                          <span className="font-semibold text-[#1f2e40]">
                            {Number(enrollment.EnrGrade).toFixed(2)}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditForm(enrollment)}
                            title="Edit grade"
                            className="rounded-lg p-2 text-[#3670b0] transition hover:bg-blue-50"
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(enrollment)}
                            title="Delete enrollment"
                            className="rounded-lg p-2 text-red-500 transition hover:bg-red-50"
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

          <div className="border-t border-[#e3e8f0] px-5 py-3 text-sm text-[#6e7d91]">
            Showing {filteredEnrollments.length.toLocaleString()} of{" "}
            {enrollments.length.toLocaleString()} enrollments
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#1f2e40]">
                  {editingEnrollment
                    ? "Edit Enrollment Grade"
                    : "Add Enrollment"}
                </h2>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  {editingEnrollment
                    ? "Update the student's grade."
                    : "Register a student in a course offering."}
                </p>
              </div>
              <button
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg p-2 text-[#6e7d91] hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={17} className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Student <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={!!editingEnrollment}
                  value={form.StdID}
                  onChange={(event) =>
                    setForm({ ...form, StdID: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select student</option>
                  {students.map((student) => (
                    <option key={student.StdID} value={student.StdID}>
                      {student.StdName} ({student.StdID})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Course Offering <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={!!editingEnrollment}
                  value={form.OfferNo}
                  onChange={(event) =>
                    setForm({ ...form, OfferNo: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select offering</option>
                  {offerings.map((offering) => {
                    const course = courses.find(
                      (item) => item.CrsNo === offering.CrsNo,
                    );

                    return (
                      <option key={offering.OfferNo} value={offering.OfferNo}>
                        {offering.OfferNo} — {course?.CrsTitle ?? offering.CrsNo} (
                        {offering.OffSemester} {offering.OffYear})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Grade
                </label>
                <input
                  type="number"
                  min="0"
                  max="4"
                  step="0.01"
                  value={form.EnrGrade}
                  onChange={(event) =>
                    setForm({ ...form, EnrGrade: event.target.value })
                  }
                  placeholder="Leave blank if not graded"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
                <p className="mt-1 text-xs text-[#8a97a8]">
                  Enter a grade from 0 to 4, or leave it blank.
                </p>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#e3e8f0] pt-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-[#e3e8f0] px-4 py-2.5 text-sm font-medium text-[#526174] hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#3670b0] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098] disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingEnrollment
                      ? "Save Changes"
                      : "Add Enrollment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
