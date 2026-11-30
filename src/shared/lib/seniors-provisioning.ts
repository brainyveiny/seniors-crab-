/**
 * Seniors account provisioning policy (Deliverable C / SEC-02).
 *
 * Public self-registration is disabled. Schools are provisioned by Seniors
 * operations (super admin), and school admins provision teachers, students and
 * parents, then share single-use activation links.
 */
export const SENIORS_PROVISIONED_NOTICE =
  "Seniors accounts are provisioned directly by your school.";

export const SENIORS_PROVISIONED_HELP =
  "Ask your school administrator for your login or an activation link. Schools interested in Seniors can request a pilot from the Seniors team.";

/** Where /seniors/signup now sends visitors. */
export const SENIORS_SIGNUP_REDIRECT = "/seniors/login?notice=provisioned";

/** Public activation page for invitation links. */
export const SENIORS_ACTIVATE_PATH = "/seniors/activate";
