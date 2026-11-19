import { referenceValueService } from "@/services/reference-value.service";
import { termService } from "@/services/term.service";
import { staffService } from "@/services/staff.service";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { classService } from "@/services/class.service";
import {
  getOnboardingStatus,
  onboardingDoneStorageKey,
  type OnboardingStatus,
} from "@/models/onboarding.model";

class OnboardingService {
  private static instance: OnboardingService;

  public static getInstance(): OnboardingService {
    if (!OnboardingService.instance) {
      OnboardingService.instance = new OnboardingService();
    }
    return OnboardingService.instance;
  }

  public getOrganizationId(): string {
    return staffService.getOrganizationId();
  }

  public markCompleteLocally(): void {
    const orgId = this.getOrganizationId();
    try {
      sessionStorage.setItem(onboardingDoneStorageKey(orgId), "1");
      localStorage.setItem(onboardingDoneStorageKey(orgId), "1");
    } catch {
      /* ignore */
    }
  }

  public isMarkedCompleteLocally(): boolean {
    const orgId = this.getOrganizationId();
    try {
      return (
        sessionStorage.getItem(onboardingDoneStorageKey(orgId)) === "1" ||
        localStorage.getItem(onboardingDoneStorageKey(orgId)) === "1"
      );
    } catch {
      return false;
    }
  }

  public clearLocalMark(): void {
    const orgId = this.getOrganizationId();
    try {
      sessionStorage.removeItem(onboardingDoneStorageKey(orgId));
      localStorage.removeItem(onboardingDoneStorageKey(orgId));
    } catch {
      /* ignore */
    }
  }

  public async getStatus(): Promise<OnboardingStatus> {
    const [refs, terms, institution, classes] = await Promise.all([
      referenceValueService.getAll(),
      termService.getAll(),
      collegeService.institution().catch(() => ({ iscollege: false, institutiontype: "" })),
      classService.getAll().catch(() => []),
    ]);
    const college = Boolean(institution.iscollege) || isCollegeInstitution(institution.institutiontype);
    const hasProgrammeSection = college
      ? classes.some((c) => String(c.admissionBatchId || "").trim().length > 0)
      : true;
    const status = getOnboardingStatus(refs, terms.length, college, hasProgrammeSection);
    if (status.complete) {
      this.markCompleteLocally();
      return status;
    }
    if (this.isMarkedCompleteLocally()) {
      return { ...status, complete: true };
    }
    this.clearLocalMark();
    return status;
  }
}

export const onboardingService = OnboardingService.getInstance();
