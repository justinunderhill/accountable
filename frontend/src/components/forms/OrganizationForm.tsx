import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useIndustries, useSaveOrganization } from "../../api/queries";
import type { Organization } from "../../api/types";
import { Dialog } from "../ui/Dialog";
import { useToast } from "../ui/Toast";
import { Field, InputField, applyServerErrors, describe } from "./Field";
import { FormActions } from "./FormActions";

/** Add https:// to a website typed without it. */
export function withScheme(website: string): string {
  const trimmed = website.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(200, "Keep this to 200 characters or fewer."),
  website: z
    .string()
    .trim()
    .refine((v) => v === "" || /^(https?:\/\/)?[^\s.]+\.[^\s]+$/i.test(v), "Enter a website, such as acme.com."),
  industry: z.string().trim(),
  notes: z.string(),
});
type Values = z.input<typeof schema>;
type Output = z.output<typeof schema>;
const FIELDS = ["name", "website", "industry", "notes"];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization;
  onSaved?: (org: Organization) => void;
}

export function OrganizationForm(props: Props) {
  // Mount the form only while open, so it starts fresh each time.
  return props.open ? <OrganizationFormBody {...props} /> : null;
}

const NEW_ORGANIZATION: Values = { name: "", website: "", industry: "", notes: "" };

function valuesOf(organization: Organization): Values {
  return {
    name: organization.name,
    website: organization.website ?? "",
    industry: organization.industry ?? "",
    notes: organization.notes ?? "",
  };
}

function OrganizationFormBody({ open, onOpenChange, organization, onSaved }: Props) {
  const save = useSaveOrganization();
  const industries = useIndustries().data ?? [];
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: organization ? valuesOf(organization) : NEW_ORGANIZATION,
  });

  const onSubmit = async (values: Output) => {
    setFormError(null);
    try {
      const saved = await save.mutateAsync({
        id: organization?.id,
        input: {
          name: values.name.trim(),
          website: withScheme(values.website) || null,
          industry: values.industry.trim() || null,
          notes: values.notes.trim() || null,
        },
      });
      toast.success("Organization saved");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={organization ? "Edit organization" : "New organization"}>
      <form className="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <InputField id="org-name" label="Name" error={errors.name} {...register("name")} />
        <InputField
          id="org-website"
          label="Website"
          placeholder="acme.com"
          error={errors.website}
          optional
          {...register("website")}
        />
        <InputField
          id="org-industry"
          label="Industry"
          list="org-industries"
          error={errors.industry}
          optional
          {...register("industry")}
        />
        <datalist id="org-industries">
          {industries.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field id="org-notes" label="Notes" error={errors.notes?.message} optional>
          <textarea
            id="org-notes"
            className="input"
            rows={3}
            {...register("notes")}
            {...describe("org-notes", errors.notes?.message)}
          />
        </Field>
        <FormActions
          error={formError}
          saveLabel={organization ? "Save changes" : "Add organization"}
          saving={isSubmitting}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </Dialog>
  );
}
