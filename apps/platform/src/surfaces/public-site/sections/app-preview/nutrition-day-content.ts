export const NUTRITION_DAY = {
  title: "My nutrition",
  days: [
    { letter: "M", date: 14 },
    { letter: "T", date: 15 },
    { letter: "W", date: 16 },
    { letter: "T", date: 17 },
    { letter: "F", date: 18 },
    { letter: "S", date: 19 },
    { letter: "S", date: 20 },
  ],
  selectedDate: 17,
  targetKcal: 1800,
  macros: [
    {
      id: "protein",
      name: "Protein",
      percent: 30,
      toneClassName: "bg-tint-red",
    },
    { id: "carbs", name: "Carbs", percent: 50, toneClassName: "bg-tint-blue" },
    { id: "fat", name: "Fat", percent: 20, toneClassName: "bg-tint-amber" },
  ],
  meals: [
    {
      id: "breakfast",
      name: "Breakfast",
      dish: "Greek yogurt bowl",
      kcal: 480,
      minutes: 10,
    },
    {
      id: "lunch",
      name: "Lunch",
      dish: "Warm quinoa bowl",
      kcal: 620,
      minutes: 20,
    },
    {
      id: "dinner",
      name: "Dinner",
      dish: "Lemon ginger salmon",
      kcal: 700,
      minutes: 25,
    },
  ],
} as const;
