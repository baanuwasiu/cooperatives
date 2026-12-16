
import React, { useState } from "react";
import { MemberLedger } from "@/portals/staff/data/ledgers/membersLedger";
import { formatAmount } from "@/shared/utils/formatAmount";
import { Button } from "@/shared/ui/button";

type Props = {
  member: MemberLedger;
  onToggleStatus: (id: number, newStatus: "Active" | "Suspended") => void;
};

export default function MemberLedgerProfileDetails({ member, onToggleStatus }: Props) {
  const [status, setStatus] = useState<"Active" | "Suspended">(member.status);

  // On status change (simulate update)
  function handleStatusChange() {
    const newStatus = status === "Active" ? "Suspended" : "Active";
    setStatus(newStatus);
    onToggleStatus(member.id, newStatus);
  }

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-xl shadow border p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row gap-6 border-b pb-4 mb-4">
        <img
          src={member.imageUrl}
          alt={`${member.fullName} avatar`}
          className="w-24 h-24 rounded-full object-cover border self-center md:self-auto"
        />
        <div className="flex-1 flex flex-col sm:flex-row gap-4">
          <div className="flex-1 min-w-[220px]">
            <div className="text-xl font-bold">{member.fullName}</div>
            <div className="text-sm text-muted-foreground">Member ID: {member.memberId}</div>
            <span className={`inline-block mt-2 px-2 py-1 rounded-full text-xs font-semibold ${
              status === "Active"
                ? "bg-green-100 text-green-800"
                : "bg-red-100 text-red-700"
            }`}>
              {status}
            </span>
          </div>
          <div className="flex flex-col items-start gap-2 flex-shrink-0 md:items-end md:justify-between">
            <Button
              variant={status === "Active" ? "destructive" : "outline"}
              onClick={handleStatusChange}
              size="sm"
            >
              {status === "Active" ? "Suspend member" : "Activate member"}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Personal Information */}
        <section>
          <h3 className="font-semibold mb-2 text-primary">Personal Information</h3>
          <div>
            <div className="text-xs text-muted-foreground">Gender</div>
            <div>{member.gender}</div>
          </div>
          <div className="mt-3">
            <div className="text-xs text-muted-foreground">Registration Date</div>
            <div>{member.registrationDate}</div>
          </div>
        </section>

        {/* Contact Details */}
        <section>
          <h3 className="font-semibold mb-2 text-primary">Contact Details</h3>
          <div>
            <div className="text-xs text-muted-foreground">Telephone</div>
            <div>{member.telephone}</div>
          </div>
          <div className="mt-3">
            <div className="text-xs text-muted-foreground">Email</div>
            <div>{member.email}</div>
          </div>
          <div className="mt-3">
            <div className="text-xs text-muted-foreground">Location</div>
            <div>{member.location}</div>
          </div>
        </section>

        {/* Next-of-Kin Details */}
        <section>
          <h3 className="font-semibold mb-2 text-primary">Next-of-Kin Details</h3>
          <div>
            <div className="text-xs text-muted-foreground">Name</div>
            <div>{member.nextOfKin.name}</div>
          </div>
          <div className="mt-3">
            <div className="text-xs text-muted-foreground">Relationship</div>
            <div>{member.nextOfKin.relationship}</div>
          </div>
          <div className="mt-3">
            <div className="text-xs text-muted-foreground">Phone</div>
            <div>{member.nextOfKin.phone}</div>
          </div>
        </section>
      </div>

      <section>
        <h3 className="font-semibold mb-2 text-primary">Savings & Deductions Instructions</h3>
        <table className="w-full border rounded overflow-hidden">
          <thead>
            <tr className="bg-muted">
              <th className="p-2 text-xs font-semibold text-left">Tranche</th>
              <th className="p-2 text-xs font-semibold text-left">Deductions Enabled?</th>
              <th className="p-2 text-xs font-semibold text-left">Amount (₦)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="p-2">First Tranche</td>
              <td className="p-2">{member.deductionInstructions.tranche1.enabled ? "Yes" : "No"}</td>
              <td className="p-2">{formatAmount(member.deductionInstructions.tranche1.amount)}</td>
            </tr>
            <tr>
              <td className="p-2">Second Tranche</td>
              <td className="p-2">{member.deductionInstructions.tranche2.enabled ? "Yes" : "No"}</td>
              <td className="p-2">{formatAmount(member.deductionInstructions.tranche2.amount)}</td>
            </tr>
          </tbody>
        </table>
        <div className="text-xs text-muted-foreground mt-2">Members control savings deductions elsewhere; this section reflects the current instructions.</div>
      </section>
    </div>
  );
}
