import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";

import { PasswordInput } from "@/components/shared/PasswordInput";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hostKind, onStudentHost } from "@/app/host";
import { AuthLayout } from "@/features/auth/AuthLayout";
import { login, type User } from "@/features/auth/api";
import { GoogleMark } from "@/features/auth/components/GoogleMark";
import {
  googleSignInAvailable,
  useGoogleSignIn,
} from "@/features/auth/google/useGoogleSignIn";
import { destinationAfterSignIn } from "@/features/auth/home";
import { OtherHostLink } from "@/features/auth/components/OtherHostLink";
import { isWrongHost } from "@/features/auth/wrongHost";
import { loginSchema, type LoginValues } from "@/features/auth/loginSchema";
import { readJoinContext } from "@/features/join/context";
import { ApiError } from "@/lib/api/errors";
import { useOrganization } from "@/lib/organization";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { authStore, useAuthStore } from "@/stores/auth";
import { useAppState } from "@/stores/appState";
import { signInAccount } from "@/features/auth/accountPreferences";
import {
  subscribeTransitions,
  TransitionPendingError,
  transitionStatus,
} from "@/lib/api/authTransition";
import { accountDepartureNeedsRetry } from "@/features/auth/accountDeparture";
import { checkLogoutCleanup } from "@/features/auth/useSession";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const GOOGLE_NOTE = "login-google-note";

const MAX_PASSWORD_LENGTH = 512;

/**
 * noPassword says a text cannot be anyone's password: the contract takes 8 to
 * 512 characters, and refuses others before it looks at the account.
 */
function noPassword(text: string): boolean {
  const length = [...text].length;
  return length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH;
}

/** accountsChanging says that someone is still being signed in or out on this device. */
function accountsChanging(): boolean {
  const { kind } = transitionStatus();
  return kind !== "idle" && kind !== "refresh";
}

/**
 * LoginPage is §5.1's password sign-in and §5.3's Google entry point. When a
 * visitor arrives from joining a class, it names the class and hands the
 * signed-in user back to `/join/:code` to finish. Its link for a visitor who
 * holds a class code names the student host's join page from the staff host,
 * which has none (§5.8). Someone already signed in, who followed "Đăng nhập" on
 * quizzivy.com say, goes where a sign-in would take them (T-R11.23), once
 * nothing of the account before them is left to clear.
 */
export default function LoginPage() {
  const { t } = useTranslation();
  useDocumentTitle(t("login.title"));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [indeterminate, setIndeterminate] = useState(false);
  const google = useGoogleSignIn();
  const { signIn, joinCodes } = useOrganization();
  const showGoogle = signIn.google && googleSignInAvailable();
  const [error, setError] = useState<string | null>(null);
  const [elsewhere, setElsewhere] = useState(false);
  const [remembered] = useState(readJoinContext);
  const joining = joinCodes ? remembered : null;

  const next = params.get("next") ?? undefined;

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const submitting = form.formState.isSubmitting;
  const user = useAuthStore((s) => s.user);
  const changing = useSyncExternalStore(subscribeTransitions, accountsChanging);
  const arrival = (who: User) =>
    joining ? `/join/${joining.code}` : destinationAfterSignIn(next, who);
  const clear = { onChange: () => setError(null) };

  const onValid = async (values: LoginValues) => {
    setError(null);
    setElsewhere(false);
    try {
      const operation = signInAccount(
        "login",
        (ticket) => login(values.email, values.password, ticket),
        queryClient,
        () => mounted.current,
      );
      const failedLease = authStore.captureActor();
      const result = await operation.catch((cause: unknown) => {
        if (!authStore.isCurrent(failedLease)) {
          throw new DOMException("Superseded", "AbortError");
        }
        throw cause;
      });
      if (!mounted.current || !authStore.isCurrent(result.actor)) return;
      useAppState.getState().setBootPhase("ready");
      await navigate(arrival(result.user), { replace: true });
    } catch (cause) {
      if (
        !mounted.current ||
        (cause instanceof DOMException && cause.name === "AbortError")
      )
        return;
      setIndeterminate(
        cause instanceof TransitionPendingError ||
          transitionStatus().phase === "cleanup",
      );
      setElsewhere(isWrongHost(cause));
      setError(messageFor(cause, values.password));
    }
  };
  const onInvalid = (errors: FieldErrors<LoginValues>) => {
    const missing =
      errors.email?.message === "login.errors.emailRequired" || errors.password;
    setError(t(missing ? "login.missingFields" : "login.errors.emailInvalid"));
  };

  function messageFor(cause: unknown, password = "") {
    if (cause instanceof TransitionPendingError) {
      if (cause.phase === "cleanup" && accountDepartureNeedsRetry())
        return t("auth.transition.cleanupFailed");
      return t(
        cause.phase === "cleanup"
          ? "auth.transition.cleanupPending"
          : "auth.transition.accountPending",
      );
    }
    if (transitionStatus().phase === "cleanup")
      return t("auth.transition.cleanupFailed");
    if (!(cause instanceof ApiError)) return t("login.failed");
    if (
      cause.code !== "INVALID_CREDENTIALS" &&
      !(cause.status === 400 && noPassword(password))
    )
      return cause.message;
    return t(
      hostKind() === "staff"
        ? "login.invalidCredentialsStaff"
        : "login.invalidCredentials",
    );
  }

  // A sign-in from this page leaves by itself, once it has settled.
  if (user !== null && !submitting && !changing)
    return <Navigate to={arrival(user)} replace />;

  const shown = error ?? (showGoogle ? google.error : null);

  return (
    <AuthLayout
      footer={joinCodes ? <JoinLine otherClass={joining !== null} /> : undefined}
    >
      <div>
        <h1 className="text-h1">{t("login.title")}</h1>
        <p className="text-muted-fg mt-1">
          {joining
            ? t("login.joinSubtitle", { className: joining.className })
            : t("login.subtitle")}
        </p>
      </div>

      {showGoogle && (
        <>
          <Button
            type="button"
            variant="outline"
            size="xl"
            className="group/login-busy bg-card shadow-card hover:bg-muted text-body w-full gap-2.5 font-medium"
            aria-busy={google.pending || undefined}
            aria-describedby={joining ? GOOGLE_NOTE : undefined}
            onClick={() => {
              if (!google.pending) void google.start({ next, joinCode: joining?.code });
            }}
          >
            {google.pending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-[18px] animate-spin group-focus-within/login-busy:[animation-play-state:paused] group-hover/login-busy:[animation-play-state:paused] motion-reduce:animate-none"
              />
            ) : (
              <GoogleMark className="size-[18px]" />
            )}
            {t("login.continueWithGoogle")}
          </Button>
          {joining && (
            <p id={GOOGLE_NOTE} className="text-muted-fg text-meta -mt-2 text-center">
              {t("login.googleCreates")}
            </p>
          )}
          {signIn.password && (
            <div className="text-muted-fg text-meta flex items-center gap-3">
              <span aria-hidden="true" className="bg-border h-px flex-1" />
              {t("login.orWithEmail")}
              <span aria-hidden="true" className="bg-border h-px flex-1" />
            </div>
          )}
        </>
      )}

      {!showGoogle && !signIn.password && (
        <Alert variant="warning" className="text-ui flex gap-2.5">
          <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
          <span>{t("login.noMethod")}</span>
        </Alert>
      )}

      {shown && (
        <Alert variant="danger" className="text-ui flex gap-2.5">
          <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
          <span>
            {shown}
            {elsewhere && error !== null && (
              <>
                {" "}
                <OtherHostLink />
              </>
            )}
          </span>
          {indeterminate && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                const lease = authStore.captureActor();
                const cleanup = checkLogoutCleanup();
                if (
                  mounted.current &&
                  authStore.isCurrent(lease) &&
                  transitionStatus().phase === "cleanup"
                )
                  setError(t("auth.transition.cleanupPending"));
                void cleanup
                  .then(() => {
                    if (!mounted.current || !authStore.isCurrent(lease)) {
                      return;
                    }
                    if (transitionStatus().kind === "idle") {
                      setIndeterminate(false);
                      setError(null);
                    }
                  })
                  .catch((cause: unknown) => {
                    if (!mounted.current || !authStore.isCurrent(lease)) return;
                    setIndeterminate(true);
                    setError(messageFor(cause));
                  });
              }}
            >
              {t(
                accountDepartureNeedsRetry()
                  ? "common.retry"
                  : "auth.transition.checkStatus",
              )}
            </Button>
          )}
        </Alert>
      )}

      {signIn.password && (
        <form
          onSubmit={(e) => {
            if (submitting) {
              e.preventDefault();
              return;
            }
            void form.handleSubmit(onValid, onInvalid)(e);
          }}
          className="flex flex-col gap-5"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("login.email")}</Label>
            <Input
              id="email"
              type="email"
              size="xl"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t("login.emailPlaceholder")}
              {...form.register("email", clear)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="password">{t("login.password")}</Label>
              <Link
                to="/forgot-password"
                className="text-muted-fg hover:text-fg text-sm no-underline"
              >
                {t("login.forgot")}
              </Link>
            </div>
            <PasswordInput
              id="password"
              size="xl"
              autoComplete="current-password"
              {...form.register("password", clear)}
            />
          </div>

          <Button
            type="submit"
            size="xl"
            className="group/login-busy w-full"
            aria-busy={submitting || undefined}
          >
            {submitting && (
              <LoaderCircle
                aria-hidden="true"
                className="size-[17px] animate-spin group-focus-within/login-busy:[animation-play-state:paused] group-hover/login-busy:[animation-play-state:paused] motion-reduce:animate-none"
              />
            )}
            {t(submitting ? "login.submitting" : "login.submit")}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

/**
 * JoinLine leads to where a class code is typed, which is the student host's
 * (§5.8). `otherClass` says the visitor is already on the way to a class.
 */
function JoinLine({ otherClass }: Readonly<{ otherClass: boolean }>) {
  const { t } = useTranslation();
  const elsewhere = onStudentHost("/join");
  const style = "text-fg font-medium underline underline-offset-[3px]";
  const words = t(otherClass ? "login.otherCode" : "login.joinClass");
  return (
    <p>
      {t(otherClass ? "login.otherClass" : "login.haveCode")}{" "}
      {elsewhere === null ? (
        <Link to="/join" className={style}>
          {words}
        </Link>
      ) : (
        <a href={elsewhere} className={style}>
          {words}
        </a>
      )}
    </p>
  );
}
