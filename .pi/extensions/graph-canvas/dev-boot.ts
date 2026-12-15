// dev-only: boots the extension with a fake pi so the server can be tested outside pi
import factory from "./index.ts";

const fakePi: any = {
  on(event: string, handler: any) {
    if (event === "session_start") {
      handler({}, { ui: { setStatus: () => {}, notify: () => {} } });
    }
  },
  registerCommand: () => {},
};

factory(fakePi);
console.log("dev server booted (fake pi)");
