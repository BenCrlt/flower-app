import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Ban } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  useCancelOrderMutation,
  useCancelSaleMutation,
} from "../hooks/useCancelSalesMutations";

interface ConfirmCancellationDialogProps {
  label: string;
  title: string;
  description: string;
  isPending: boolean;
  onConfirm: (close: () => void) => void;
}

function ConfirmCancellationDialog({
  label,
  title,
  description,
  isPending,
  onConfirm,
}: ConfirmCancellationDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    // Les clics (y compris dans le dialogue, rendu en portail) ne doivent pas
    // déplier ou replier la ligne de la commande.
    <span onClick={(event) => event.stopPropagation()}>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            title={label}
            className="text-destructive hover:text-destructive"
          >
            <Ban />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Retour
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={() => onConfirm(() => setOpen(false))}
            >
              Confirmer l'annulation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}

export function CancelSaleButton({
  saleId,
  budgetLineName,
}: {
  saleId: number;
  budgetLineName: string;
}) {
  const { mutate, isPending } = useCancelSaleMutation({
    onSuccess: () => toast.success("Vente annulée"),
    onError: (error) => toast.error(error.message),
  });

  return (
    <ConfirmCancellationDialog
      label={`Annuler la vente ${budgetLineName}`}
      title="Annuler la vente ?"
      description={`La vente « ${budgetLineName} » restera visible mais ne comptera plus dans aucun total. L'annulation est définitive.`}
      isPending={isPending}
      onConfirm={(close) => mutate({ saleId }, { onSuccess: close })}
    />
  );
}

export function CancelOrderButton({ orderId }: { orderId: number }) {
  const { mutate, isPending } = useCancelOrderMutation({
    onSuccess: () => toast.success("Commande annulée"),
    onError: (error) => toast.error(error.message),
  });

  return (
    <ConfirmCancellationDialog
      label="Annuler la commande"
      title="Annuler la commande ?"
      description="Toutes les ventes de la commande resteront visibles mais ne compteront plus dans aucun total. L'annulation est définitive."
      isPending={isPending}
      onConfirm={(close) => mutate({ orderId }, { onSuccess: close })}
    />
  );
}
