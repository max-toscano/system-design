import { StateGraph, Annotation, START, END } from "@langchain/langgraph";

// Define the state shape flowing through the graph
const GraphState = Annotation.Root({
  messages: Annotation<string[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
  // Set by the router node to pick the next step
  route: Annotation<"greet" | "echo" | "done">({
    reducer: (_, next) => next,
    default: () => "echo",
  }),
});

export type GraphStateType = typeof GraphState.State;

// Node: classify the latest user message
async function classifyNode(
  state: GraphStateType
): Promise<Partial<GraphStateType>> {
  const last = state.messages.at(-1) ?? "";
  const lower = last.toLowerCase();

  let route: "greet" | "echo" | "done" = "echo";
  if (/^(hi|hello|hey|yo)\b/.test(lower)) route = "greet";
  else if (/^(bye|exit|quit)\b/.test(lower)) route = "done";

  return { route };
}

// Node: respond to a greeting
async function greetNode(
  state: GraphStateType
): Promise<Partial<GraphStateType>> {
  return { messages: ["Bot: Hello! How can I help you today?"] };
}

// Node: echo the message back
async function echoNode(
  state: GraphStateType
): Promise<Partial<GraphStateType>> {
  const last = state.messages.at(-1) ?? "";
  return { messages: [`Bot (echo): ${last}`] };
}

// Node: wrap up the conversation
async function endNode(
  state: GraphStateType
): Promise<Partial<GraphStateType>> {
  return { messages: ["Bot: Goodbye! 👋"] };
}

// Build the graph
const workflow = new StateGraph(GraphState)
  .addNode("classify", classifyNode)
  .addNode("greet", greetNode)
  .addNode("echo", echoNode)
  .addNode("end", endNode)
  .addEdge(START, "classify")
  .addConditionalEdges("classify", (state) => state.route, {
    greet: "greet",
    echo: "echo",
    done: "end",
  })
  .addEdge("greet", END)
  .addEdge("echo", END)
  .addEdge("end", END);

export const graph = workflow.compile();

// Convenience runner for the API layer
export async function runGraph(userMessage: string): Promise<string[]> {
  const result = await graph.invoke({ messages: [userMessage] });
  // Filter out the user's own message from the output
  return result.messages.slice(1);
}
