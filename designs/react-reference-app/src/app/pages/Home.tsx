import { Navbar } from "../components/Navbar";
import { Hero } from "../components/Hero";
import { About } from "../components/About";
import { Platform } from "../components/Platform";
import { WorkoutSchedule } from "../components/WorkoutSchedule";
import { Nutrition } from "../components/Nutrition";
import { CycleSyncing } from "../components/CycleSyncing";
import { MyMethod } from "../components/MyMethod";
import { FooterCTA } from "../components/FooterCTA";

export function Home() {
  return (
    <main className="w-full min-h-screen">
      <Navbar />
      <Hero />
      <Platform />
      <WorkoutSchedule />
      <Nutrition />
      <CycleSyncing />
      <About />
      <MyMethod />
      <FooterCTA />
    </main>
  );
}
