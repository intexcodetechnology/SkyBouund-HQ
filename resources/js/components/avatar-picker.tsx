import { useForm, usePage } from '@inertiajs/react';
import { Camera, Check, Trash2, Upload, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import AvatarController from '@/actions/App/Http/Controllers/Settings/AvatarController';
import InputError from '@/components/input-error';
import ProfileAvatar from '@/components/profile-avatar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import type { Auth } from '@/types';

export type AvatarPreset = { key: string; label: string; url: string };

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export default function AvatarPicker({ presets }: { presets: AvatarPreset[] }) {
    const { auth } = usePage<{ auth: Auth }>().props;
    const [open, setOpen] = useState(false);
    const [photoUrl, setPhotoUrl] = useState<string>();
    const fileInput = useRef<HTMLInputElement>(null);
    const form = useForm<{ photo: File | null; preset: string | null }>({
        photo: null,
        preset: null,
    });

    useEffect(
        () => () => {
            if (photoUrl) URL.revokeObjectURL(photoUrl);
        },
        [photoUrl],
    );

    const reset = () => {
        form.reset();
        form.clearErrors();
        setPhotoUrl(undefined);
    };
    const changeOpen = (next: boolean) => {
        if (!next) reset();
        setOpen(next);
    };
    const selectPhoto = (file?: File) => {
        if (!file) return;
        form.clearErrors();
        if (!PHOTO_TYPES.includes(file.type)) {
            form.setError('photo', 'Choose a JPG, PNG or WebP image.');
            return;
        }
        if (file.size > MAX_PHOTO_BYTES) {
            form.setError('photo', 'The photo must be 2 MB or smaller.');
            return;
        }
        form.setData({ photo: file, preset: null });
        setPhotoUrl(URL.createObjectURL(file));
    };
    const selectPreset = (key: string) => {
        form.clearErrors();
        form.setData({ photo: null, preset: key });
        setPhotoUrl(undefined);
    };
    const options = {
        preserveScroll: true,
        onSuccess: () => changeOpen(false),
    };
    const preview =
        photoUrl ??
        presets.find((preset) => preset.key === form.data.preset)?.url ??
        auth.user.avatar;

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                    <Camera aria-hidden="true" /> Change Picture
                </Button>
            </DialogTrigger>
            <DialogContent className="avatar-picker">
                <DialogTitle>Profile picture</DialogTitle>
                <DialogDescription>
                    Upload your own photo or pick an avatar.
                </DialogDescription>
                <div className="avatar-picker-upload">
                    <ProfileAvatar
                        user={{ ...auth.user, avatar: preview }}
                        className="avatar-picker-preview"
                    />
                    <div>
                        <input
                            ref={fileInput}
                            type="file"
                            accept={PHOTO_TYPES.join(',')}
                            className="sr-only"
                            tabIndex={-1}
                            aria-label="Photo file"
                            onChange={(event) => {
                                selectPhoto(event.target.files?.[0]);
                                // Allows choosing the same file again.
                                event.target.value = '';
                            }}
                        />
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => fileInput.current?.click()}
                        >
                            <Upload aria-hidden="true" /> Upload Picture
                        </Button>
                        <p>JPG, PNG or WebP, up to 2 MB.</p>
                    </div>
                </div>
                <InputError message={form.errors.photo ?? form.errors.preset} />
                <div
                    className="avatar-picker-grid"
                    role="group"
                    aria-label="Avatars"
                >
                    {presets.map((preset) => (
                        <button
                            key={preset.key}
                            type="button"
                            aria-label={preset.label}
                            title={preset.label}
                            aria-pressed={form.data.preset === preset.key}
                            onClick={() => selectPreset(preset.key)}
                        >
                            <img src={preset.url} alt="" />
                            {form.data.preset === preset.key && (
                                <Check aria-hidden="true" />
                            )}
                        </button>
                    ))}
                </div>
                <DialogFooter className="gap-2">
                    {auth.user.avatar && (
                        <Button
                            type="button"
                            variant="destructive-outline"
                            className="sm:mr-auto"
                            disabled={form.processing}
                            onClick={() =>
                                form.delete(
                                    AvatarController.destroy.url(),
                                    options,
                                )
                            }
                        >
                            <Trash2 aria-hidden="true" /> Remove Picture
                        </Button>
                    )}
                    <Button
                        type="button"
                        disabled={
                            form.processing ||
                            (!form.data.photo && !form.data.preset)
                        }
                        onClick={() =>
                            form.post(AvatarController.update.url(), options)
                        }
                    >
                        <Save aria-hidden="true" />
                        Save Picture
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
