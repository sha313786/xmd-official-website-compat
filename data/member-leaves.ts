export interface MemberLeaveEntry {
  memberName: string;
  aliases?: string[];
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
}

export interface MemberLeaveSummary {
  totalDays: number;
  entries: MemberLeaveEntry[];
}

/**
 * Approved Discord leave records for the nov-dec promotion cycle.
 * Used to display leave badges/days directly on promotion lists.
 */
export const MEMBER_LEAVES: MemberLeaveEntry[] = [
  {
    memberName: "LEHMER WISS",
    startDate: "29/10/2026",
    endDate: "02/12/2026",
    days: 30,
    reason: "Out of station (work related)",
  },
  {
    memberName: "TECHU CHETTAN",
    aliases: ["ADITHYAN THEKKEDATH", "TECHU"],
    startDate: "28/10/2026",
    endDate: "01/12/2026",
    days: 30,
    reason: "Health issues",
  },
  {
    memberName: "SANTHAN FRANKO",
    startDate: "11/11/2026",
    endDate: "27/11/2026",
    days: 16,
    reason: "Sem Exam",
  },
  {
    memberName: "AMI DIAZ",
    startDate: "11/11/2026",
    endDate: "21/11/2026",
    days: 10,
    reason: "Sem Exam",
  },
  {
    memberName: "FRANKIE RIDER",
    startDate: "11/11/2026",
    endDate: "27/11/2026",
    days: 16,
    reason: "Sem Exam",
  },
  {
    memberName: "MAXY RUSSO",
    startDate: "11/11/2026",
    endDate: "11/11/2026",
    days: 1,
    reason: "Exam (meeting)",
  },
  {
    memberName: "THANKAPPAN CHETTIYAAR",
    startDate: "13/11/2026",
    endDate: "16/11/2026",
    days: 4,
    reason: "Going for a trip",
  },
  {
    memberName: "MAXY RUSSO",
    startDate: "16/11/2026",
    endDate: "05/12/2026",
    days: 20,
    reason: "Sem Exam",
  },
  {
    memberName: "OJUS GAJEENDRAN",
    startDate: "17/11/2026",
    endDate: "22/11/2026",
    days: 6,
    reason: "Night shift",
  },
  {
    memberName: "REX CHARLIE",
    startDate: "20/11/2026",
    endDate: "10/12/2026",
    days: 20,
    reason: "Sem Exam",
  },
  {
    memberName: "CYPHER MON",
    startDate: "23/11/2026",
    endDate: "25/11/2026",
    days: 2,
    reason: "Out of station",
  },
  {
    memberName: "THANKAPPAN CHETTIYAAR",
    startDate: "25/11/2026",
    endDate: "05/12/2026",
    days: 10,
    reason: "PC complaint (warranty claim)",
  },
  {
    memberName: "SUNDARESHAN PILLAI",
    startDate: "01/12/2026",
    endDate: "03/12/2026",
    days: 2,
    reason: "Not at home (work related)",
  },
  {
    memberName: "SHAAN ALEXANDER",
    startDate: "06/12/2026",
    endDate: "08/12/2026",
    days: 2,
    reason: "Annual vacation travel",
  },
  // Additional approved LOAs
  {
    memberName: "NOLA ZOE",
    startDate: "05/12/2026",
    endDate: "03/01/2027",
    days: 30,
    reason: "Going to Dubai with family for a trip",
  },
  {
    memberName: "MANI ASARI",
    aliases: ["MANIYASHARI", "MANI ASHARI"],
    startDate: "14/12/2026",
    endDate: "01/01/2027",
    days: 19,
    reason: "EMS LOA / recovery",
  },
  {
    memberName: "TECHU CHETTAN",
    aliases: ["ADITHYAN THEKKEDATH", "TECHU"],
    startDate: "18/12/2026",
    endDate: "31/12/2026",
    days: 14,
    reason: "Medical rest",
  },
  {
    memberName: "OJUS GAJEENDRAN",
    startDate: "29/12/2026",
    endDate: "03/01/2027",
    days: 6,
    reason: "Night shift (can't do duty during peak hrs)",
  },
];

function normalizeName(name: string): string {
  return name.trim().toUpperCase().replace(/\s+/g, " ");
}

export function getMemberLeaveSummary(fullName?: string | null): MemberLeaveSummary {
  if (!fullName) {
    return { totalDays: 0, entries: [] };
  }

  const normalized = normalizeName(fullName);

  const entries = MEMBER_LEAVES.filter((entry) => {
    const candidates = [entry.memberName, ...(entry.aliases ?? [])].map(
      normalizeName
    );
    return candidates.includes(normalized);
  });

  const totalDays = entries.reduce((sum, entry) => sum + entry.days, 0);

  return { totalDays, entries };
}
