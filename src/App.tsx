import { parsePath, useRoute } from "./lib";
import { Home } from "./screens/Home";
import { HowWeKnow } from "./screens/HowWeKnow";
import { Recipe } from "./screens/Recipe";
import { Report } from "./screens/Report";
import { NotFound } from "./screens/States";

export default function App() {
  const path = useRoute();
  const route = parsePath(path);
  // A new key for each link, so every screen starts fresh.
  switch (route.screen) {
    case "home":
      return <Home key={path} />;
    case "recipe":
      return <Recipe key={path} slug={route.slug} />;
    case "report":
      return <Report key={path} slug={route.slug} />;
    case "how":
      return <HowWeKnow key={path} slug={route.slug} />;
    default:
      return <NotFound key={path} />;
  }
}
