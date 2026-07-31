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
      <div className="h-dvh overflow-y-auto flex flex-col">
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
