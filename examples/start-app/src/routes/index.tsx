import { createFileRoute } from "@tanstack/react-router";
import { LocaleSelector, Num, Plural, T, Var } from "@loqua/tanstack-start";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const unread = 3;
  return (
    <main>
      <LocaleSelector />
      <h1>
        <T>Welcome to Loqua</T>
      </h1>
      <p>
        <T>
          Hello <b><Var name="user">Ada</Var></b>, you have{" "}
          <Plural n={unread} one="one new message">
            <Num>{unread}</Num> new messages
          </Plural>
          .
        </T>
      </p>
    </main>
  );
}
