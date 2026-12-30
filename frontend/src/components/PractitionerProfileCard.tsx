import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Shield } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "../api/client";
import { Button } from "./ui/button";
import { Input, Textarea } from "./ui/form-fields";

interface MyPractitionerProfile {
  headline: string;
  bio: string;
  modalities: string[];
  languages: string[];
  years_experience: number | null;
  is_verified: boolean;
}

export function PractitionerProfileCard() {
  const qc = useQueryClient();
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [modalitiesText, setModalitiesText] = useState("");
  const [languagesText, setLanguagesText] = useState("");
  const [yearsExp, setYearsExp] = useState("");

  const { data: profile, isLoading } = useQuery({
    queryKey: ["my-practitioner-profile"],
    queryFn: ({ signal }) => apiFetch<MyPractitionerProfile>("/api/me/practitioner-profile", { signal }),
  });

  useEffect(() => {
    if (!profile) return;
    setHeadline(profile.headline || "");
    setBio(profile.bio || "");
    setModalitiesText((profile.modalities || []).join(", "));
    setLanguagesText((profile.languages || []).join(", "));
    setYearsExp(profile.years_experience != null ? String(profile.years_experience) : "");
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<MyPractitionerProfile>("/api/me/practitioner-profile", {
        method: "PATCH",
        body: JSON.stringify({
          headline: headline.trim(),
          bio: bio.trim(),
          modalities: modalitiesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          languages: languagesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          years_experience: yearsExp.trim() ? Number(yearsExp) : null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-practitioner-profile"] });
      qc.invalidateQueries({ queryKey: ["practitioners"] });
      toast.success("Practitioner profile saved.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not save profile.");
    },
  });

  return (
    <section className="space-y-5 rounded-[20px] border border-linen bg-white p-6 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-medium text-ink">Public Practitioner Profile</h2>
          <p className="mt-1 text-xs text-stone-600">
            Shown on the Human Practitioners directory. Verification is managed solely by platform
            administrators.
          </p>
        </div>
        {!isLoading && profile && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-linen bg-ivory px-3 py-1 text-xs font-medium text-forest">
            {profile.is_verified ? (
              <>
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified
              </>
            ) : (
              <>
                <Shield className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                Unverified
              </>
            )}
          </span>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <div className="md:col-span-2">
          <Input
            id="practitioner-headline"
            label="Headline"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g. Breathwork & Mindfulness Facilitator"
            maxLength={140}
          />
        </div>
        <div className="md:col-span-2">
          <Textarea
            id="practitioner-bio"
            label="About your approach"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            placeholder="Share your background and what participants can expect…"
          />
        </div>
        <Input
          id="practitioner-modalities"
          label="Modalities"
          helper="Comma-separated (e.g. Breathwork, Meditation)"
          value={modalitiesText}
          onChange={(e) => setModalitiesText(e.target.value)}
        />
        <Input
          id="practitioner-languages"
          label="Languages"
          helper="Comma-separated (e.g. English, Hindi)"
          value={languagesText}
          onChange={(e) => setLanguagesText(e.target.value)}
        />
        <Input
          id="practitioner-years"
          label="Years of experience"
          type="number"
          min={0}
          max={80}
          value={yearsExp}
          onChange={(e) => setYearsExp(e.target.value)}
        />
        <div className="flex items-end md:justify-end">
          <Button type="submit" size="md" loading={saveMutation.isPending}>
            Save practitioner profile
          </Button>
        </div>
      </form>
    </section>
  );
}
