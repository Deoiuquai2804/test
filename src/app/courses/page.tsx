
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  BookOpen,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  Pencil,
  Trash2,
} from "lucide-react";

type Department = {
  DepID: string | number;
  DepName: string;
};

type Course = {
  CrsNo: string;
  CrsTitle: string;
  CrsCredit: number;
  DepID: string | number;
  Department?: Department | null;
};

type CourseForm = {
  CrsNo: string;
  CrsTitle: string;
  CrsCredit: string;
  DepID: string;
};

const emptyForm: CourseForm = {
  CrsNo: "",
  CrsTitle: "",
  CrsCredit: "3",
  DepID: "",
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<string | null>(null);
  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const fetchData = async () => {
    setLoading(true);
    setError("");

    const [courseResult, departmentResult] = await Promise.all([
      supabase
        .from("Course")
        .select("CrsNo, CrsTitle, CrsCredit, DepID")
        .order("CrsNo", { ascending: true }),
      supabase
        .from("Department")
        .select("DepID, DepName")
        .order("DepName", { ascending: true }),
    ]);

    if (courseResult.error) {
      setError(courseResult.error.message);
      setCourses([]);
    } else {
      const courseRows = (courseResult.data ?? []) as Course[];
      const departmentRows = (departmentResult.data ?? []) as Department[];

      const coursesWithDepartment = courseRows.map((course) => ({
        ...course,
        Department:
          departmentRows.find(
            (department) =>
              String(department.DepID) === String(course.DepID),
          ) ?? null,
      }));

      setCourses(coursesWithDepartment);
    }

    if (departmentResult.error) {
      setError((current) =>
        current
          ? `${current} | ${departmentResult.error!.message}`
          : departmentResult.error!.message,
      );
      setDepartments([]);
    } else {
      setDepartments((departmentResult.data ?? []) as Department[]);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredCourses = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return courses;

    return courses.filter((course) => {
      const departmentName = course.Department?.DepName ?? "";

      return (
        String(course.CrsNo).toLowerCase().includes(keyword) ||
        course.CrsTitle.toLowerCase().includes(keyword) ||
        departmentName.toLowerCase().includes(keyword)
      );
    });
  }, [courses, search]);

  const openAddForm = () => {
    setEditingCourse(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (course: Course) => {
    setEditingCourse(course.CrsNo);
    setForm({
      CrsNo: course.CrsNo,
      CrsTitle: course.CrsTitle,
      CrsCredit: String(course.CrsCredit),
      DepID: String(course.DepID),
    });
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingCourse(null);
    setForm(emptyForm);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    const courseNo = form.CrsNo.trim();
    const courseTitle = form.CrsTitle.trim();
    const credits = Number(form.CrsCredit);

    if (!courseNo || !courseTitle || !form.DepID) {
      setFormError("Please complete all required fields.");
      return;
    }

    if (!Number.isFinite(credits) || credits <= 0) {
      setFormError("Credits must be greater than 0.");
      return;
    }

    const wasEditing = editingCourse !== null;
    const courseId = wasEditing ? editingCourse! : courseNo;

    const courseData = {
      CrsTitle: courseTitle,
      CrsCredit: credits,
      DepID: form.DepID,
    };

    setSaving(true);

    const result = wasEditing
      ? await supabase
          .from("Course")
          .update(courseData)
          .eq("CrsNo", editingCourse!)
      : await supabase.from("Course").insert([
          {
            CrsNo: courseNo,
            ...courseData,
          },
        ]);

    setSaving(false);

    if (result.error) {
      setFormError(result.error.message);
      return;
    }

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Course",
      recordId: courseId,
      description: wasEditing
        ? `Updated course ${courseTitle} (${courseId})`
        : `Added course ${courseTitle} (${courseId})`,
    });

    setSuccessMessage(
      wasEditing
        ? "Course updated successfully."
        : "Course added successfully.",
    );

    setShowForm(false);
    setEditingCourse(null);
    setForm(emptyForm);
    await fetchData();
  };

  const handleDelete = async (courseNo: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete course "${courseNo}"?`,
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    const { error: deleteError } = await supabase
      .from("Course")
      .delete()
      .eq("CrsNo", courseNo);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await logActivity({
      action: "Deleted",
      entityType: "Course",
      recordId: courseNo,
      description: `Deleted course ${courseNo}`,
    });

    setSuccessMessage("Course deleted successfully.");
    await fetchData();
  };

  return (
    <AppShell title="Courses">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#1f2e40]">
              Course Management
            </h1>
            <p className="mt-1 text-sm text-[#6e7d91]">
              Manage courses and their department assignments.
            </p>
          </div>

          <button
            onClick={openAddForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098]"
          >
            <Plus size={18} />
            Add New Course
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Total Courses</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {courses.length}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <BookOpen size={22} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Matching Courses</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {filteredCourses.length}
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
                Course List
              </h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage all courses in the system.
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
                  placeholder="Search courses..."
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
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-[#f8fafc] text-xs uppercase text-[#6e7d91]">
                <tr>
                  <th className="px-5 py-4 font-semibold">Course ID</th>
                  <th className="px-5 py-4 font-semibold">Course Name</th>
                  <th className="px-5 py-4 font-semibold">Credits</th>
                  <th className="px-5 py-4 font-semibold">Department</th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf0f4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      Loading courses...
                    </td>
                  </tr>
                ) : filteredCourses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      No courses found.
                    </td>
                  </tr>
                ) : (
                  filteredCourses.map((course) => (
                    <tr
                      key={course.CrsNo}
                      className="transition hover:bg-[#f8fafc]"
                    >
                      <td className="px-5 py-4 font-medium text-[#3670b0]">
                        {course.CrsNo}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#1f2e40]">
                        {course.CrsTitle}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {course.CrsCredit}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {course.Department?.DepName ?? course.DepID}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditForm(course)}
                            title="Edit course"
                            className="rounded-lg p-2 text-[#3670b0] transition hover:bg-blue-50"
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(course.CrsNo)}
                            title="Delete course"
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
            Showing {filteredCourses.length} of {courses.length} courses
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#1f2e40]">
                  {editingCourse ? "Edit Course" : "Add New Course"}
                </h2>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Enter the course information below.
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
                  Course ID <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={form.CrsNo}
                  disabled={!!editingCourse}
                  onChange={(event) =>
                    setForm({ ...form, CrsNo: event.target.value })
                  }
                  placeholder="e.g. IT101"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Course Name <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={form.CrsTitle}
                  onChange={(event) =>
                    setForm({ ...form, CrsTitle: event.target.value })
                  }
                  placeholder="Enter course name"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Credits <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={form.CrsCredit}
                  onChange={(event) =>
                    setForm({ ...form, CrsCredit: event.target.value })
                  }
                  placeholder="Enter number of credits"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.DepID}
                  onChange={(event) =>
                    setForm({ ...form, DepID: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option
                      key={department.DepID}
                      value={String(department.DepID)}
                    >
                      {department.DepName} ({department.DepID})
                    </option>
                  ))}
                </select>
                {departments.length === 0 && (
                  <p className="mt-1 text-xs text-red-500">
                    No departments available. Check the Department table and
                    its SELECT policy.
                  </p>
                )}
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
                    : editingCourse
                      ? "Save Changes"
                      : "Add Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
