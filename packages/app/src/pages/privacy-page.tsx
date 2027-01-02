import { type ReactNode, useId } from "react";
import { Link } from "react-router";
import { PageLayout } from "./page-layout.tsx";

export const ISSUES_URL = "https://github.com/dsaltares/wargaming-simulator/issues";

function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-2">
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const linkClass = "underline underline-offset-4";

// req: page.privacy
// req: page.privacy-games
// req: page.privacy-google
// req: page.privacy-results
export function PrivacyPage() {
  return (
    <PageLayout>
      <article className="grid max-w-prose gap-6 text-left">
        <h1 className="text-2xl font-semibold">Privacy</h1>
        <Section title="What is stored about an account">
          <ul className="list-disc pl-6">
            <li>Your email address, and whether you have confirmed it.</li>
            <li>Your username.</li>
            <li>
              If your account has a password, a hash of your password, never the password itself.
            </li>
            <li>For each session, the IP address and the browser it was started from.</li>
            <li>When the account and each session were created and last changed.</li>
          </ul>
          <p>
            A password reset link is kept until it is used or expires, after 1 hour. Nothing else is
            stored, and your email address is never shown to other players.
          </p>
        </Section>
        <Section title="Google">
          <p>
            Signing in with Google tells Google that you use this app. The server then stores your
            email address and Google's ID for your account. It never stores your name or picture at
            Google, nor any access to anything at Google.
          </p>
          <p>
            Disconnecting Google on your account page, or deleting your account, removes Google's
            ID.
          </p>
        </Section>
        <Section title="Emails">
          <p>
            Emails about your account, to confirm your address or reset your password, are delivered
            by Resend.
          </p>
        </Section>
        <Section title="Cookies">
          <p>
            One cookie keeps you signed in. It is set when you sign in and removed when you sign
            out.
          </p>
          <p>
            During a sign-in with Google, another cookie follows it from start to end. It lasts at
            most 5 minutes.
          </p>
        </Section>
        <Section title="Solo games">
          <p>
            Solo games, and the choices you make at the table, stay in your browser. They are never
            sent to the server.
          </p>
        </Section>
        <Section title="Online games">
          <ul className="list-disc pl-6">
            <li>The online games you are in, and when you joined each one.</li>
            <li>
              For each game: the pack it uses, its number of seats, the name it was given, when it
              was created and last reopened, and its invite link.
            </li>
            <li>A hash of a private game's password, never the password itself.</li>
            <li>
              What each player did on a game's table and when: every move, undo and redo, as the
              game's log.
            </li>
          </ul>
          <p>
            Other signed-in players see the names of games and the usernames of their players while
            a game is unfinished, never your email address.
          </p>
        </Section>
        <Section title="Finished games">
          <ul className="list-disc pl-6">
            <li>
              When a game is finished: its result (who won, a draw, no result, or abandoned after 90
              days without play), who finished it, and when.
            </li>
            <li>
              A copy of who played it, in the order they joined, and whether each won or conceded.
            </li>
          </ul>
          <p>
            Only its players see these. Anyone else who opens a finished game learns only that it is
            finished. A finished game is kept, with its table and log, until each of its players has
            removed it from their games or deleted their account. Removing it doesn't take your name
            out of it for the players who kept it.
          </p>
        </Section>
        <Section title="Deleting your account">
          <p>
            Choose "Delete account…" on your{" "}
            <Link to="/account" className={linkClass}>
              account page
            </Link>
            . You leave every online game you are in, and a game with nobody left is deleted. What
            you did on a game's table stays in that game, without your account: no one can tell it
            was yours. In the finished games others kept, you are named "Deleted player" instead.
            Everything else stored about the account is deleted at once. Backups can keep deleted
            data for up to 7 months, until they are replaced.
          </p>
        </Section>
        <Section title="Questions">
          <p>
            Ask in the project's{" "}
            <a href={ISSUES_URL} className={linkClass}>
              GitHub issues
            </a>
            .
          </p>
        </Section>
      </article>
    </PageLayout>
  );
}
