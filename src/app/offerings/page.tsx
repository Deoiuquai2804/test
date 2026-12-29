
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  Search,
  CalendarDays,
  RefreshCw,
  AlertCircle,
  Plus,
  X,
  Pencil,
  Trash2,
} from "lucide-react";

type Course = {
  CrsNo: string;
  CrsTitle: string;
};

type Lecturer = {
  LecID: string;
  LecName: string;
};

type Offering = {
  OfferNo: string;
  CrsNo: string;
  OffSemester: string;
  OffYear: number;
  OffLocation: string | null;
  OffTime: string | null;
  OffDay: string | null;
  LecID: string;
  Course?: Course | null;
  Lecturer?: Lecturer | null;
};

type OfferingForm = {
  OfferNo: string;
  CrsNo: string;
  OffSemester: string;
  OffYear: string;
  OffLocation: string;
  OffTime: string;
  OffDay: string;
  LecID: string;
};

const emptyForm: OfferingForm = {
  OfferNo: "",
  CrsNo: "",
  OffSemester: "",
  OffYear: String(new Date().getFullYear()),
  OffLocation: "",
  OffTime: "",
  OffDay: "",
  LecID: "",
};

export default function OfferingsPage() {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingOffering, setEditingOffering] = useState<string | null>(null);
  const [form, setForm] = useState<OfferingForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError("");

    const [offeringResult, courseResult, lecturerResult] = await Promise.all([
      supabase
        .from("Offering")
        .select(
          "OfferNo, CrsNo, OffSemester, OffYear, OffLocation, OffTime, OffDay, LecID",
        )
        .order("OfferNo", { ascending: true }),
      supabase
        .from("Course")
        .select("CrsNo, CrsTitle")
        .order("CrsTitle", { ascending: true }),
      supabase
        .from("Lecturer")
        .select("LecID, LecName")
        .order("LecName", { ascending: true }),
    ]);

    if (offeringResult.error) {
      setError(offeringResult.error.message);
      setOfferings([]);
    } else {
      const offeringRows = (offeringResult.data ?? []) as Offering[];
      const courseRows = (courseResult.data ?? []) as Course[];
      const lecturerRows = (lecturerResult.data ?? []) as Lecturer[];

      const rowsWithRelations = offeringRows.map((offering) => ({
        ...offering,
        Course:
          courseRows.find((course) => course.CrsNo === offering.CrsNo) ?? null,
        Lecturer:
          lecturerRows.find(
            (lecturer) => lecturer.LecID === offering.LecID,
          ) ?? null,
      }));

      setOfferings(rowsWithRelations);
    }

    const relatedErrors = [
      courseResult.error?.message,
      lecturerResult.error?.message,
    ].filter(Boolean);

    if (relatedErrors.length > 0) {
      setError((current) =>
        [current, ...relatedErrors].filter(Boolean).join(" | "),
      );
    }

    setCourses((courseResult.data ?? []) as Course[]);
    setLecturers((lecturerResult.data ?? []) as Lecturer[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredOfferings = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return offerings;

    return offerings.filter((offering) => {
      const courseTitle = offering.Course?.CrsTitle ?? "";
      const lecturerName = offering.Lecturer?.LecName ?? "";

      return (
        offering.OfferNo.toLowerCase().includes(keyword) ||
        offering.CrsNo.toLowerCase().includes(keyword) ||
        courseTitle.toLowerCase().includes(keyword) ||
        offering.OffSemester.toLowerCase().includes(keyword) ||
        String(offering.OffYear).includes(keyword) ||
        String(offering.OffLocation ?? "").toLowerCase().includes(keyword) ||
        String(offering.OffDay ?? "").toLowerCase().includes(keyword) ||
        lecturerName.toLowerCase().includes(keyword)
      );
    });
  }, [offerings, search]);

  const openAddForm = () => {
    setEditingOffering(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (offering: Offering) => {
    setEditingOffering(offering.OfferNo);
    setForm({
      OfferNo: offering.OfferNo,
      CrsNo: offering.CrsNo,
      OffSemester: offering.OffSemester,
      OffYear: String(offering.OffYear),
      OffLocation: offering.OffLocation ?? "",
      OffTime: offering.OffTime ?? "",
      OffDay: offering.OffDay ?? "",
      LecID: offering.LecID,
    });
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingOffering(null);
    setForm(emptyForm);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    const offerNo = form.OfferNo.trim();
    const year = Number(form.OffYear);

    if (
      !offerNo ||
      !form.CrsNo ||
      !form.OffSemester.trim() ||
      !form.OffYear.trim() ||
      !form.LecID
    ) {
      setFormError("Please complete all required fields.");
      return;
    }

    if (!Number.isInteger(year) || year <= 0) {
      setFormError("Please enter a valid year.");
      return;
    }

    const offeringData = {
      OfferNo: offerNo,
      CrsNo: form.CrsNo,
      OffSemester: form.OffSemester.trim(),
      OffYear: year,
      OffLocation: form.OffLocation.trim() || null,
      OffTime: form.OffTime.trim() || null,
      OffDay: form.OffDay.trim() || null,
      LecID: form.LecID,
    };

    const wasEditing = editingOffering !== null;
    const oldOfferNo = editingOffering;

    setSaving(true);

    const result = wasEditing
      ? await supabase
          .from("Offering")
          .update(offeringData)
          .eq("OfferNo", oldOfferNo!)
      : await supabase.from("Offering").insert([offeringData]);

    setSaving(false);

    if (result.error) {
      setFormError(result.error.message);
      return;
    }

    await logActivity({
      action: wasEditing ? "Updated" : "Added",
      entityType: "Offering",
      recordId: offerNo,
      description: wasEditing
        ? oldOfferNo !== offerNo
          ? `Updated offering ID from ${oldOfferNo} to ${offerNo}`
          : `Updated offering ${offerNo}`
        : `Added offering ${offerNo}`,
    });

    setSuccessMessage(
      wasEditing
        ? "Offering updated successfully."
        : "Offering added successfully.",
    );

    setShowForm(false);
    setEditingOffering(null);
    setForm(emptyForm);
    await fetchData();
  };

  const handleDelete = async (offerNo: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete offering "${offerNo}"?`,
    );

    if (!confirmed) return;

    setError("");
    setSuccessMessage("");

    const { error: deleteError } = await supabase
      .from("Offering")
      .delete()
      .eq("OfferNo", offerNo);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await logActivity({
      action: "Deleted",
      entityType: "Offering",
      recordId: offerNo,
      description: `Deleted offering ${offerNo}`,
    });

    setSuccessMessage("Offering deleted successfully.");
    await fetchData();
  };

  return (
    <AppShell title="Offerings">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#1f2e40]">
              Offering Management
            </h1>
            <p className="mt-1 text-sm text-[#6e7d91]">
              Manage course offerings, schedules and assigned lecturers.
            </p>
          </div>

          <button
            onClick={openAddForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3670b0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d6098]"
          >
            <Plus size={18} />
            Add New Offering
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Total Offerings</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {offerings.length}
                </p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3 text-[#3670b0]">
                <CalendarDays size={22} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e3e8f0] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#6e7d91]">Matching Offerings</p>
                <p className="mt-2 text-2xl font-bold text-[#1f2e40]">
                  {filteredOfferings.length}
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
              <h2 className="font-semibold text-[#1f2e40]">Offering List</h2>
              <p className="mt-1 text-sm text-[#6e7d91]">
                View and manage all course offerings.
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
                  placeholder="Search offerings..."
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
            <table className="w-full min-w-[1150px] text-left text-sm">
              <thead className="bg-[#f8fafc] text-xs uppercase text-[#6e7d91]">
                <tr>
                  <th className="px-5 py-4 font-semibold">Offering ID</th>
                  <th className="px-5 py-4 font-semibold">Course</th>
                  <th className="px-5 py-4 font-semibold">Semester</th>
                  <th className="px-5 py-4 font-semibold">Year</th>
                  <th className="px-5 py-4 font-semibold">Day / Time</th>
                  <th className="px-5 py-4 font-semibold">Location</th>
                  <th className="px-5 py-4 font-semibold">Lecturer</th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf0f4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      Loading offerings...
                    </td>
                  </tr>
                ) : filteredOfferings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-10 text-center text-[#6e7d91]"
                    >
                      No offerings found.
                    </td>
                  </tr>
                ) : (
                  filteredOfferings.map((offering) => (
                    <tr
                      key={offering.OfferNo}
                      className="transition hover:bg-[#f8fafc]"
                    >
                      <td className="px-5 py-4 font-medium text-[#3670b0]">
                        {offering.OfferNo}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#1f2e40]">
                          {offering.Course?.CrsTitle ?? offering.CrsNo}
                        </p>
                        <p className="mt-1 text-xs text-[#8a97a8]">
                          {offering.CrsNo}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {offering.OffSemester}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {offering.OffYear}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        <p>{offering.OffDay || "—"}</p>
                        <p className="mt-1 text-xs text-[#8a97a8]">
                          {offering.OffTime || "—"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {offering.OffLocation || "—"}
                      </td>
                      <td className="px-5 py-4 text-[#526174]">
                        {offering.Lecturer?.LecName ?? offering.LecID}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditForm(offering)}
                            title="Edit offering"
                            className="rounded-lg p-2 text-[#3670b0] transition hover:bg-blue-50"
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            onClick={() => handleDelete(offering.OfferNo)}
                            title="Delete offering"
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
            Showing {filteredOfferings.length} of {offerings.length} offerings
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e8f0] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#1f2e40]">
                  {editingOffering ? "Edit Offering" : "Add New Offering"}
                </h2>
                <p className="mt-1 text-sm text-[#6e7d91]">
                  Enter the offering information below.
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
                  Offering ID <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={form.OfferNo}
                  disabled={saving}
                  onChange={(event) =>
                    setForm({ ...form, OfferNo: event.target.value })
                  }
                  placeholder="Enter offering ID"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Course <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.CrsNo}
                  disabled={saving}
                  onChange={(event) =>
                    setForm({ ...form, CrsNo: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select course</option>
                  {courses.map((course) => (
                    <option key={course.CrsNo} value={course.CrsNo}>
                      {course.CrsTitle} ({course.CrsNo})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                    Semester <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    value={form.OffSemester}
                    onChange={(event) =>
                      setForm({ ...form, OffSemester: event.target.value })
                    }
                    placeholder="e.g. Fall"
                    className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                    Year <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={form.OffYear}
                    onChange={(event) =>
                      setForm({ ...form, OffYear: event.target.value })
                    }
                    placeholder="e.g. 2026"
                    className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Lecturer <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.LecID}
                  disabled={saving}
                  onChange={(event) =>
                    setForm({ ...form, LecID: event.target.value })
                  }
                  className="w-full rounded-lg border border-[#e3e8f0] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3670b0] disabled:bg-gray-100"
                >
                  <option value="">Select lecturer</option>
                  {lecturers.map((lecturer) => (
                    <option key={lecturer.LecID} value={lecturer.LecID}>
                      {lecturer.LecName} ({lecturer.LecID})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Day
                </label>
                <input
                  value={form.OffDay}
                  onChange={(event) =>
                    setForm({ ...form, OffDay: event.target.value })
                  }
                  placeholder="e.g. Monday"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Time
                </label>
                <input
                  value={form.OffTime}
                  onChange={(event) =>
                    setForm({ ...form, OffTime: event.target.value })
                  }
                  placeholder="e.g. 07:00 - 09:30"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1f2e40]">
                  Location
                </label>
                <input
                  value={form.OffLocation}
                  onChange={(event) =>
                    setForm({ ...form, OffLocation: event.target.value })
                  }
                  placeholder="e.g. Room A101"
                  className="w-full rounded-lg border border-[#e3e8f0] px-3 py-2.5 text-sm outline-none focus:border-[#3670b0]"
                />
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
                    : editingOffering
                      ? "Save Changes"
                      : "Add Offering"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
