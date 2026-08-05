import { ThemeProvider } from "@/components/theme-provider";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { ChordBuilderEditor } from "@/components/chord-builder/chord-builder-editor";

function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {/* `id` is load-bearing: `html`/`body` are pinned `overflow-hidden`
          (globals.css), so this div — not `window` — is the only element that
          ever scrolls. `use-scroll-collapse.ts` looks it up by this id since a
          scroll listener has to attach to the actual scrolling element. */}
      <div id="app-scroll-root" className="h-dvh overflow-y-auto flex flex-col">
        <SiteHeader />
        <main className="flex flex-1 flex-col">
          <ChordBuilderEditor />
        </main>
      </div>
      <Toaster />
    </ThemeProvider>
  );
}

export default App;
