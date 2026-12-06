
"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/app-shell";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Building2,
  GraduationCap,
  BookOpen,
  Users,
  ChevronDown,
  ChevronRight,
  UserPlus,
  BookPlus,
  CalendarPlus,
  FileUp,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  Activity,
} from "lucide-react";

type EnrollmentTerm = {
  OfferNo: string;
  OffSemester: string | null;
  OffYear: number | null;
};

type ChartItem = {
  label: string;
  value: number;
};

type AdminActivity = {
  ActivityID: number;
  AdminName: string;
  Action: string;
  EntityType: string;
  RecordID: string | null;
  Description: string;
  CreatedAt: string;
};

export default function Dashboard() {
  const [statistics, setStatistics] = useState({
    students: 0,
    departments: 0,
    courses: 0,
    lecturers: 0,
  });

  const [monthlyEnrollments, setMonthlyEnrollments] = useState<ChartItem[]>([]);
  const [activities, setActivities] = useState<AdminActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function fetchDashboardData() {
      try {
        setLoading(true);
        setError("");

        const [
          studentResult,
          departmentResult,
          courseResult,
          lecturerResult,
        ] = await Promise.all([
          supabase.from("Student").select("*", { count: "exact", head: true }),
          supabase.from("Department").select("*", { count: "exact", head: true }),
          supabase.from("Course").select("*", { count: "exact", head: true }),
          supabase.from("Lecturer").select("*", { count: "exact", head: true }),
        ]);

        const results = [
          studentResult,
          departmentResult,
          courseResult,
          lecturerResult,
        ];

        const failedResult = results.find((result) => result.error);

        if (failedResult?.error) {
          throw failedResult.error;
        }

        if (!mounted) return;

        setStatistics({
          students: studentResult.count ?? 0,
          departments: departmentResult.count ?? 0,
          courses: courseResult.count ?? 0,
          lecturers: lecturerResult.count ?? 0,
        });

        // Fetch all Enrollment records, avoiding Supabase's 1,000-row limit.
        const allEnrollments: { OfferNo: string }[] = [];
        const pageSize = 1000;
        let from = 0;

        while (true) {
          const { data, error: enrollmentError } = await supabase
            .from("Enrollment")
            .select("OfferNo")
            .order("OfferNo", { ascending: true })
            .range(from, from + pageSize - 1);

          if (enrollmentError) throw enrollmentError;

          const rows = data ?? [];
          allEnrollments.push(...rows);

          if (rows.length < pageSize) break;
          from += pageSize;
        }

        const { data: offerings, error: offeringError } = await supabase
          .from("Offering")
          .select("OfferNo, OffSemester, OffYear");

        if (offeringError) throw offeringError;

        const termMap = new Map<string, number>();

        const offeringMap = new Map(
          ((offerings ?? []) as EnrollmentTerm[]).map((item) => [
            item.OfferNo,
            `${item.OffSemester ?? "Unknown"} ${item.OffYear ?? ""}`.trim(),
          ])
        );

        allEnrollments.forEach((enrollment) => {
          const term = offeringMap.get(enrollment.OfferNo);

          if (term) {
            termMap.set(term, (termMap.get(term) ?? 0) + 1);
          }
        });

        const chartData = Array.from(termMap.entries())
          .map(([label, value]) => ({ label, value }))
          .sort((a, b) =>
            a.label.localeCompare(b.label, undefined, {
              numeric: true,
            })
          )
          .slice(-7);

        if (mounted) {
          setMonthlyEnrollments(chartData);
        }
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard data."
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    async function fetchRecentActivities() {
      try {
        setActivityLoading(true);
        setActivityError("");

        const { data, error } = await supabase
          .from("AdminActivity")
          .select(
            "ActivityID, AdminName, Action, EntityType, RecordID, Description, CreatedAt"
          )
          .order("CreatedAt", { ascending: false })
          .limit(5);

        if (error) throw error;

        if (mounted) {
          setActivities((data ?? []) as AdminActivity[]);
        }
      } catch (err) {
        console.error("Recent activities loading error:", err);

        if (mounted) {
          setActivityError(
            err instanceof Error
              ? err.message
              : "Unable to load recent activities."
          );
        }
      } finally {
        if (mounted) setActivityLoading(false);
      }
    }

    fetchDashboardData();
    fetchRecentActivities();

    return () => {
      mounted = false;
    };
  }, []);

  const statisticsCards = [
    {
      label: "Total Students",
      value: statistics.students,
      description: "Across all departments",
      icon: GraduationCap,
      color: "blue",
    },
    {
      label: "Departments",
      value: statistics.departments,
      description: "Academic departments",
      icon: Building2,
      color: "green",
    },
    {
      label: "Courses",
      value: statistics.courses,
      description: "Available in catalog",
      icon: BookOpen,
      color: "purple",
    },
    {
      label: "Lecturers",
      value: statistics.lecturers,
      description: "Teaching staff members",
      icon: Users,
      color: "orange",
    },
  ];

  const maxValue = Math.max(
    1,
    ...monthlyEnrollments.map((item) => item.value)
  );

  const chartMax = Math.ceil(maxValue / 50) * 50 || 50;

  const chartLabels = [
    chartMax,
    Math.round(chartMax * 0.75),
    Math.round(chartMax * 0.5),
    Math.round(chartMax * 0.25),
    0,
  ];

  const quickActions = [
    {
      title: "Add Student",
      description: "Manage student records",
      href: "/students",
      icon: UserPlus,
    },
    {
      title: "Add Course",
      description: "Manage the course catalog",
      href: "/courses",
      icon: BookPlus,
    },
    {
      title: "Create Offering",
      description: "Manage course offerings",
      href: "/offerings",
      icon: CalendarPlus,
    },
    {
      title: "Manage Enrollments",
      description: "View enrollment records",
      href: "/enrollments",
      icon: FileUp,
    },
  ];

  function formatActivityTime(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Unknown time";

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <AppShell title="Dashboard">
      <div className="dashboard-content">
        <section className="welcome-row">
          <div>
            <h2>Welcome back, Admin</h2>
            <p>
              Here is an overview of your institution’s academic records.
            </p>
          </div>

          <button className="academic-year-button">
            Academic Records
            <ChevronDown size={15} />
          </button>
        </section>

        {error && (
          <div className="error-message">
            Unable to load some dashboard data: {error}
          </div>
        )}

        <section className="statistics-grid">
          {statisticsCards.map((stat) => {
            const Icon = stat.icon;

            return (
              <article className="stat-card" key={stat.label}>
                <div className={`stat-icon ${stat.color}`}>
                  <Icon size={20} strokeWidth={1.9} />
                </div>
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">
                  {loading ? "..." : stat.value.toLocaleString()}
                </div>
                <div className="stat-description">
                  {stat.description}
                </div>
              </article>
            );
          })}
        </section>

        <section className="dashboard-grid">
          <article className="panel enrollment-panel">
            <div className="panel-heading">
              <div>
                <h3>Enrollment Overview</h3>
                <p>Enrollment records by semester</p>
              </div>
              <div className="chart-legend">
                <span className="legend-dot" />
                Enrollments
              </div>
            </div>

            <div className="chart">
              <div className="chart-y-labels">
                {chartLabels.map((label, index) => (
                  <span key={index}>{label}</span>
                ))}
              </div>

              <div className="chart-main">
                <div className="chart-grid-lines">
                  {chartLabels.map((_, index) => (
                    <span key={index} />
                  ))}
                </div>

                <div className="chart-bars">
                  {!loading && monthlyEnrollments.length === 0 ? (
                    <p>No enrollment data available.</p>
                  ) : (
                    monthlyEnrollments.map((item) => (
                      <div className="chart-column" key={item.label}>
                        <div
                          className="chart-bar"
                          style={{
                            height: `${(item.value / chartMax) * 100}%`,
                          }}
                          title={`${item.value} enrollments`}
                        />
                        <span className="chart-month">
                          {item.label}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </article>

          <article className="panel quick-actions-panel">
            <div className="panel-heading">
              <div>
                <h3>Quick Actions</h3>
                <p>Common administration tasks</p>
              </div>
            </div>

            <div className="quick-actions-list">
              {quickActions.map((action) => {
                const Icon = action.icon;

                return (
                  <Link
                    href={action.href}
                    className="quick-action"
                    key={action.title}
                  >
                    <div className="quick-action-icon">
                      <Icon size={18} />
                    </div>

                    <div className="quick-action-text">
                      <strong>{action.title}</strong>
                      <span>{action.description}</span>
                    </div>

                    <ChevronRight
                      size={17}
                      className="quick-action-arrow"
                    />
                  </Link>
                );
              })}
            </div>
          </article>
        </section>

        <section className="panel activity-panel">
          <div className="panel-heading activity-heading">
            <div>
              <h3>Recent Activity</h3>
              <p>Latest activities performed by administrators</p>
            </div>

            <Link href="/students" className="view-all-link">
              View records <ArrowUpRight size={15} />
            </Link>
          </div>

          <div className="activity-list">
            {activityLoading ? (
              <div className="activity-item">
                <div className="activity-icon">
                  <Clock3 size={17} />
                </div>
                <div className="activity-details">
                  <strong>Loading activities...</strong>
                  <span>Please wait while we retrieve recent activities.</span>
                </div>
              </div>
            ) : activityError ? (
              <div className="activity-item">
                <div className="activity-icon">
                  <Activity size={17} />
                </div>
                <div className="activity-details">
                  <strong>Unable to load activities</strong>
                  <span>{activityError}</span>
                </div>
              </div>
            ) : activities.length === 0 ? (
              <div className="activity-item">
                <div className="activity-icon">
                  <Activity size={17} />
                </div>
                <div className="activity-details">
                  <strong>No activities yet</strong>
                  <span>
                    Add, update or delete an academic record to see it here.
                  </span>
                </div>
              </div>
            ) : (
              activities.map((item) => (
                <div className="activity-item" key={item.ActivityID}>
                  <div className="activity-icon">
                    <CheckCircle2 size={17} />
                  </div>

                  <div className="activity-details">
                    <strong>{item.Description}</strong>
                    <span>
                      {item.AdminName} · {item.Action} {item.EntityType}
                      {item.RecordID ? ` · ID: ${item.RecordID}` : ""}
                    </span>
                  </div>

                  <div className="activity-time">
                    <Clock3 size={13} />
                    {formatActivityTime(item.CreatedAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <footer className="dashboard-footer">
          <span>
            UniManage · Academic Administration System
          </span>
          <span>Dashboard</span>
        </footer>
      </div>
    </AppShell>
  );
}
