import { pathFor } from "./routes";
if (location.hash) history.replaceState(null, "", pathFor(location.hash));
import("./hiring/Portal.jsx");
