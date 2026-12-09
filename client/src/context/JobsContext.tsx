import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { API_BASE, apiFetch } from "../services/api";
import { authStorage } from "../config/authStorage";
import { UserRole } from "@talentscout/shared";

export interface JobAssessmentTask {
    type?: string;
    brief?: string;
    [key: string]: unknown;
}

export interface Job {
    id: string;
    title?: string;
    company?: string;
    location?: string;
    type?: string;
    level?: string;
    status?: string;
    description?: string;
    requirements?: string[];
    responsibilities?: string[];
    skills?: string[];
    industry?: string;
    salaryMin?: number | string | null;
    salaryMax?: number | string | null;
    createdAt?: string;
    updatedAt?: string;
    applicants?: number;
    automatedAssessment?: boolean;
    automatedInterview?: boolean;
    assessmentTask?: JobAssessmentTask;
    interviewQuestions?: unknown[];
    applicationDeadline?: string;
    interviewPrompt?: string;
    interviewConfig?: Record<string, unknown>;
    quizAssessment?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface JobsContextValue {
    jobs: Job[];
    publicJobs: Job[];
    loading: boolean;
    publicLoading: boolean;
    error: string | null;
    publicError: string | null;
    addJob: (jobData: Record<string, unknown>) => Promise<Job | undefined>;
    updateJob: (id: string, updates: Record<string, unknown>) => Promise<void>;
    deleteJob: (id: string) => Promise<void>;
    getJobsByStatus: (status: string) => Job[];
    getJobById: (id: string) => Job | undefined;
    refreshJobs: () => Promise<void>;
    refreshPublicJobs: () => Promise<void>;
}

const JobsContext = createContext<JobsContextValue | undefined>(undefined);

const INITIAL_RETRY_DELAY_MS = 2000;
const JOBS_PAGE_SIZE = 100;
const MAX_JOB_PAGES = 50; // safety cap so a misreported total can't loop forever

function dedupeById(items: Job[]): Job[] {
    const seen = new Set<string>();
    return items.filter((job) => {
        if (!job?.id || seen.has(job.id)) return false;
        seen.add(job.id);
        return true;
    });
}

// The jobs list endpoints return a paginated envelope ({ data, total, ... }).
// The app has no pagination UI and relies on the full list, so walk every page
// and return the combined, de-duplicated set. Tolerates a bare-array response.
async function fetchAllJobPages(
    fetchPage: (page: number, pageSize: number) => Promise<any>,
): Promise<Job[]> {
    const all: Job[] = [];
    let page = 1;
    for (let i = 0; i < MAX_JOB_PAGES; i += 1) {
        const data = await fetchPage(page, JOBS_PAGE_SIZE);
        const items: Job[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.data)
                ? data.data
                : [];
        all.push(...items);
        const total = typeof data?.total === "number" ? data.total : items.length;
        if (Array.isArray(data) || items.length < JOBS_PAGE_SIZE || all.length >= total) {
            break;
        }
        page += 1;
    }
    return dedupeById(all);
}

export function JobsProvider({ children }: { children: ReactNode }) {
    const [jobs, setJobs] = useState<Job[]>([]); // Recruiter's jobs (Private)
    const [publicJobs, setPublicJobs] = useState<Job[]>([]); // All Active jobs (Public)
    const [loading, setLoading] = useState(false);
    const [publicLoading, setPublicLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);              // Recruiter jobs fetch error
    const [publicError, setPublicError] = useState<string | null>(null);  // Public jobs fetch error

    // Track whether the initial auto-retry has already been scheduled, so we
    // don't loop indefinitely when the backend is genuinely unreachable.
    const myJobsRetryScheduledRef = useRef(false);
    const publicJobsRetryScheduledRef = useRef(false);
    const retryTimersRef = useRef<number[]>([]);

    // Fetch Recruiter's Jobs (Authenticated)
    const fetchMyJobs = useCallback(async () => {
        const token = authStorage.getToken();
        const role = authStorage.getUser()?.role;
        if (!token || role !== UserRole.Recruiter) return;

        try {
            setLoading(true);
            const unique = await fetchAllJobPages((page, pageSize) =>
                apiFetch(`/api/jobs/my-jobs?page=${page}&pageSize=${pageSize}`));
            setJobs(unique);
            setError(null);
        } catch (err: any) {
            console.error("Failed to fetch my jobs:", err);
            setError(err?.message || "Failed to load your jobs");
            throw err;
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch Public Jobs (Public)
    const fetchPublicJobs = useCallback(async () => {
        try {
            setPublicLoading(true);
            const unique = await fetchAllJobPages(async (page, pageSize) => {
                const response = await fetch(
                    `${API_BASE}/api/jobs?page=${page}&pageSize=${pageSize}`,
                    {
                        method: "GET",
                        headers: {
                            Accept: "application/json",
                        },
                    },
                );

                if (!response.ok) {
                    throw new Error(`Public jobs request failed (${response.status})`);
                }

                return response.json();
            });
            setPublicJobs(unique);
            setPublicError(null);
        } catch (err: any) {
            console.error("Failed to fetch public jobs:", err);
            setPublicError(err?.message || "Failed to load jobs");
            throw err;
        } finally {
            setPublicLoading(false);
        }
    }, []);

    // Initial Load with one delayed retry on transient failure
    useEffect(() => {
        const scheduleRetry = (fn: () => Promise<void>, scheduledRef: React.MutableRefObject<boolean>) => {
            if (scheduledRef.current) return;
            scheduledRef.current = true;
            const timer = window.setTimeout(() => {
                fn().catch(() => {
                    // Error is already surfaced via state; do not loop further.
                });
            }, INITIAL_RETRY_DELAY_MS);
            retryTimersRef.current.push(timer);
        };

        fetchPublicJobs().catch(() => {
            scheduleRetry(fetchPublicJobs, publicJobsRetryScheduledRef);
        });

        if (authStorage.getToken() && authStorage.getUser()?.role === UserRole.Recruiter) {
            fetchMyJobs().catch(() => {
                scheduleRetry(fetchMyJobs, myJobsRetryScheduledRef);
            });
        }

        return () => {
            retryTimersRef.current.forEach((t) => window.clearTimeout(t));
            retryTimersRef.current = [];
        };
    }, [fetchPublicJobs, fetchMyJobs]);

    useEffect(() => {
        const unsubscribe = authStorage.subscribe(() => {
            const token = authStorage.getToken();
            const role = authStorage.getUser()?.role;
            if (token && role === UserRole.Recruiter) {
                fetchMyJobs().catch(() => {});
            } else {
                setJobs([]);
                setError(null);
            }
        });
        return () => { unsubscribe(); };
    }, [fetchMyJobs]);

    // Actions
    // Refresh helpers used after successful mutations. We intentionally swallow
    // errors here so a transient post-action refresh failure does not cause the
    // mutation itself (create/update/delete/etc.) to surface as failed.
    const safeRefreshMyJobs = async () => {
        try { await fetchMyJobs(); } catch { /* error already in context state */ }
    };
    const safeRefreshPublicJobs = async () => {
        try { await fetchPublicJobs(); } catch { /* error already in context state */ }
    };

    const addJob = async (jobData: Record<string, unknown>): Promise<Job | undefined> => {
        try {
            const result = await apiFetch('/api/jobs', {
                method: 'POST',
                body: JSON.stringify(jobData)
            });
            // Only refresh once - fetchMyJobs already returns the full list
            await safeRefreshMyJobs();
            // Refresh public jobs only if the new job is active
            if (result.job?.status === 'active') {
                await safeRefreshPublicJobs();
            }
            return result.job as Job | undefined;
        } catch (error) {
            console.error("Add job failed:", error);
            throw error;
        }
    };

    const updateJob = async (id: string, updates: Record<string, unknown>): Promise<void> => {
        try {
            await apiFetch(`/api/jobs/${id}`, {
                method: 'PUT',
                body: JSON.stringify(updates)
            });
            await safeRefreshMyJobs();
            await safeRefreshPublicJobs();
        } catch (error) {
            console.error("Update job failed:", error);
            throw error;
        }
    };

    const deleteJob = async (id: string): Promise<void> => {
        try {
            await apiFetch(`/api/jobs/${id}`, {
                method: 'DELETE'
            });
            // Optimistic update
            setJobs(prev => prev.filter(job => job.id !== id));
            setPublicJobs(prev => prev.filter(job => job.id !== id));

            // Re-fetch to be sure
            await safeRefreshMyJobs();
        } catch (error) {
            console.error("Delete job failed:", error);
            throw error;
        }
    };

    const getJobsByStatus = (status: string): Job[] => {
        if (status === 'all') return jobs;
        return jobs.filter(job => job.status === status);
    };

    const getJobById = (id: string): Job | undefined => {
        // Look in both?
        // For editing (recruiter), look in myJobs (jobs).
        // For public details, look in publicJobs.
        return jobs.find(job => job.id === id) || publicJobs.find(job => job.id === id);
    };

    const value: JobsContextValue = {
        jobs,          // Recruiter's jobs
        publicJobs,    // Public active jobs
        loading,
        publicLoading,
        error,
        publicError,
        addJob,
        updateJob,
        deleteJob,
        getJobsByStatus,
        getJobById,
        refreshJobs: fetchMyJobs,
        refreshPublicJobs: fetchPublicJobs,
    };

    return (
        <JobsContext.Provider value={value}>
            {children}
        </JobsContext.Provider>
    );
}

export function useJobs(): JobsContextValue {
    const context = useContext(JobsContext);
    if (!context) {
        throw new Error('useJobs must be used within a JobsProvider');
    }
    return context;
}

export default JobsContext;
