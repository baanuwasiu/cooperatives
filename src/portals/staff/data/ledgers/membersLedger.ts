
export type MemberLedger = {
  id: number;
  memberId: string;
  fullName: string;
  imageUrl: string;
  location: string;
  telephone: string;
  registrationDate: string;
  email: string;
  status: "Active" | "Suspended";
  address: string;
  dob: string;
  gender: string;
  nextOfKin: {
    name: string;
    relationship: string;
    phone: string;
  };
  deductionInstructions: {
    tranche1: { enabled: boolean; amount: number };
    tranche2: { enabled: boolean; amount: number };
  };
};

export const membersLedger: MemberLedger[] = [
  {
    id: 1,
    memberId: "CMS001",
    fullName: "Aisha Bello",
    imageUrl: "https://randomuser.me/api/portraits/women/10.jpg",
    location: "Lagos",
    telephone: "08011223344",
    registrationDate: "2023-07-12",
    email: "aisha@cooperative.ng",
    status: "Active",
    address: "19 Admiralty Rd, Lekki Phase 1, Lagos",
    dob: "1992-04-21",
    gender: "Female",
    nextOfKin: {
      name: "Bello Kabir",
      relationship: "Brother",
      phone: "08032224455",
    },
    deductionInstructions: {
      tranche1: { enabled: true, amount: 25000 },
      tranche2: { enabled: true, amount: 25000 },
    },
  },
  {
    id: 2,
    memberId: "CMS002",
    fullName: "John Doe",
    imageUrl: "https://randomuser.me/api/portraits/men/5.jpg",
    location: "Abuja",
    telephone: "08034561278",
    registrationDate: "2022-09-03",
    email: "john@cooperative.ng",
    status: "Suspended",
    address: "101 Maitama St, Abuja",
    dob: "1988-11-12",
    gender: "Male",
    nextOfKin: {
      name: "Jane Doe",
      relationship: "Wife",
      phone: "08012349876",
    },
    deductionInstructions: {
      tranche1: { enabled: false, amount: 0 },
      tranche2: { enabled: true, amount: 40000 },
    },
  },
  {
    id: 3,
    memberId: "CMS003",
    fullName: "Mary Omondi",
    imageUrl: "https://randomuser.me/api/portraits/women/18.jpg",
    location: "Ibadan",
    telephone: "08055660011",
    registrationDate: "2022-01-27",
    email: "mary@cooperative.ng",
    status: "Active",
    address: "35 Bodija Ave, Ibadan",
    dob: "1995-02-14",
    gender: "Female",
    nextOfKin: {
      name: "Omondi Felix",
      relationship: "Father",
      phone: "08077889900",
    },
    deductionInstructions: {
      tranche1: { enabled: true, amount: 30000 },
      tranche2: { enabled: false, amount: 0 },
    },
  },
  // ...Add more records if needed
];
