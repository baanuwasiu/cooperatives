export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-white/80 backdrop-blur transition-all animate-fade-in">
      <div className="flex flex-col items-center">
        <div className="h-10 w-10 rounded-full border-4 border-muted border-t-primary animate-spin mb-5" />
        <span className="text-muted-foreground text-xs">
          Loading, please wait...
        </span>
      </div>
    </div>
  );
}
