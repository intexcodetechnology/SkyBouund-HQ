import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useForm } from '@inertiajs/react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import ProfileAvatar from '@/components/profile-avatar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { User } from '@/types';

const SIDE = 320;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const clamp = (n: number) => Math.max(-100, Math.min(100, n));
export default function ProfilePhotoEditor({ user }: { user: User }) {
    const [open, setOpen] = useState(false);
    const [image, setImage] = useState<HTMLImageElement | null>(null);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [error, setError] = useState('');
    const [preparing, setPreparing] = useState(false);
    const [loading, setLoading] = useState(false);
    const canvas = useRef<HTMLCanvasElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const ticket = useRef(0);
    const drag = useRef<{
        x: number;
        y: number;
        panX: number;
        panY: number;
    } | null>(null);
    const pendingUrl = useRef<string | null>(null);
    const form = useForm<{ photo: File | null }>({ photo: null });
    const busy = form.processing || preparing;
    function revoke() {
        if (pendingUrl.current) {
            URL.revokeObjectURL(pendingUrl.current);
            pendingUrl.current = null;
        }
    }
    useEffect(
        () => () => {
            ticket.current++;
            revoke();
        },
        [],
    );
    function reset() {
        ticket.current++;
        revoke();
        setImage(null);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setError('');
        setLoading(false);
        form.clearErrors();
        if (fileInput.current) fileInput.current.value = '';
    }
    function changeOpen(next: boolean) {
        if (busy) return;
        if (!next) reset();
        setOpen(next);
    }
    function geometry() {
        if (!image) return null;
        const scale =
            Math.max(SIDE / image.naturalWidth, SIDE / image.naturalHeight) *
            zoom;
        const width = image.naturalWidth * scale,
            height = image.naturalHeight * scale;
        const maxX = (width - SIDE) / 2,
            maxY = (height - SIDE) / 2;
        return {
            scale,
            width,
            height,
            maxX,
            maxY,
            x: -maxX + (pan.x / 100) * maxX,
            y: -maxY + (pan.y / 100) * maxY,
        };
    }
    useEffect(() => {
        const current = canvas.current;
        const g = geometry();
        if (!current || !image || !g) return;
        const context = current.getContext('2d');
        if (!context) return;
        context.clearRect(0, 0, SIDE, SIDE);
        context.drawImage(image, g.x, g.y, g.width, g.height);
    }, [image, zoom, pan, open]);
    function choose(file?: File) {
        if (!file) return;
        reset();
        if (!TYPES.includes(file.type)) {
            setError('Choose a JPG, JPEG, PNG or WebP image.');
            return;
        }
        if (file.size > MAX_BYTES) {
            setError('The image must be 5 MB or smaller.');
            return;
        }
        const current = ++ticket.current;
        setLoading(true);
        const url = URL.createObjectURL(file);
        pendingUrl.current = url;
        const img = new Image();
        img.onload = () => {
            if (current !== ticket.current) return;
            revoke();
            setLoading(false);
            if (!img.naturalWidth || !img.naturalHeight) {
                setError('This image could not be read. Choose another image.');
                return;
            }
            setImage(img);
        };
        img.onerror = () => {
            if (current !== ticket.current) return;
            revoke();
            setLoading(false);
            setError('This image could not be read. Choose another image.');
        };
        img.src = url;
    }
    function move(event: PointerEvent<HTMLCanvasElement>) {
        if (!drag.current) return;
        const g = geometry();
        if (!g) return;
        const ratio = SIDE / event.currentTarget.getBoundingClientRect().width;
        setPan({
            x: g.maxX
                ? clamp(
                      drag.current.panX +
                          (((event.clientX - drag.current.x) * ratio) /
                              g.maxX) *
                              100,
                  )
                : 0,
            y: g.maxY
                ? clamp(
                      drag.current.panY +
                          (((event.clientY - drag.current.y) * ratio) /
                              g.maxY) *
                              100,
                  )
                : 0,
        });
    }
    async function save() {
        const g = geometry();
        if (!image || !g || busy) return;
        setPreparing(true);
        setError('');
        try {
            const output = document.createElement('canvas');
            output.width = 512;
            output.height = 512;
            const context = output.getContext('2d');
            if (!context) throw Error('Image preview is unavailable.');
            context.drawImage(
                image,
                -g.x / g.scale,
                -g.y / g.scale,
                SIDE / g.scale,
                SIDE / g.scale,
                0,
                0,
                512,
                512,
            );
            const blob = await new Promise<Blob>((resolve, reject) =>
                output.toBlob(
                    (value) =>
                        value
                            ? resolve(value)
                            : reject(Error('Image could not be prepared.')),
                    'image/png',
                ),
            );
            const photo = new File([blob], 'profile-photo.png', {
                type: 'image/png',
            });
            form.transform(() => ({ photo }));
            form.post('/settings/profile/photo', {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    reset();
                    setOpen(false);
                },
            });
        } catch {
            setError(
                'The image could not be prepared. Please choose another image.',
            );
        } finally {
            setPreparing(false);
        }
    }
    function remove() {
        form.transform(() => ({ photo: null }));
        form.delete('/settings/profile/photo', {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setOpen(false);
            },
        });
    }
    return (
        <>
            <div className="profile-photo-editor">
                <ProfileAvatar user={user} className="settings-avatar-large" />
                <button
                    type="button"
                    className="profile-photo-camera"
                    aria-label="Change profile photo"
                    onClick={() => {
                        reset();
                        setOpen(true);
                    }}
                >
                    <Camera size={17} />
                </button>
            </div>
            <Dialog open={open} onOpenChange={changeOpen}>
                <DialogContent className="profile-photo-dialog">
                    <DialogHeader>
                        <DialogTitle>Profile picture</DialogTitle>
                        <DialogDescription>
                            Choose a photo, then zoom and reposition it before
                            saving.
                        </DialogDescription>
                    </DialogHeader>
                    <input
                        ref={fileInput}
                        type="file"
                        className="sr-only"
                        tabIndex={-1}
                        aria-label="Upload profile photo"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(e) => choose(e.target.files?.[0])}
                    />
                    <div className="profile-photo-preview">
                        {image ? (
                            <canvas
                                ref={canvas}
                                width={SIDE}
                                height={SIDE}
                                role="img"
                                aria-label="Cropped profile photo preview"
                                onPointerDown={(e) => {
                                    e.currentTarget.setPointerCapture(
                                        e.pointerId,
                                    );
                                    drag.current = {
                                        x: e.clientX,
                                        y: e.clientY,
                                        panX: pan.x,
                                        panY: pan.y,
                                    };
                                }}
                                onPointerMove={move}
                                onPointerUp={() => {
                                    drag.current = null;
                                }}
                                onPointerCancel={() => {
                                    drag.current = null;
                                }}
                            />
                        ) : (
                            <ProfileAvatar
                                user={user}
                                className="settings-avatar-large"
                            />
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={busy || loading}
                        onClick={() => fileInput.current?.click()}
                    >
                        <ImagePlus size={16} />
                        {loading
                            ? 'Reading image…'
                            : image
                              ? 'Choose another photo'
                              : 'Choose Photo'}
                    </Button>
                    <p className="profile-photo-hint">
                        JPG, JPEG, PNG or WebP · Maximum 5 MB.
                        {image &&
                            ' Drag the preview or use the controls below to adjust your crop.'}
                    </p>
                    {image && (
                        <div className="profile-photo-controls">
                            <label>
                                Zoom
                                <input
                                    aria-label="Photo zoom"
                                    type="range"
                                    min="1"
                                    max="3"
                                    step="0.01"
                                    value={zoom}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setZoom(Number(e.target.value))
                                    }
                                />
                            </label>
                            <label>
                                Horizontal position
                                <input
                                    aria-label="Horizontal photo position"
                                    type="range"
                                    min="-100"
                                    max="100"
                                    step="1"
                                    value={pan.x}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setPan({
                                            ...pan,
                                            x: Number(e.target.value),
                                        })
                                    }
                                />
                            </label>
                            <label>
                                Vertical position
                                <input
                                    aria-label="Vertical photo position"
                                    type="range"
                                    min="-100"
                                    max="100"
                                    step="1"
                                    value={pan.y}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setPan({
                                            ...pan,
                                            y: Number(e.target.value),
                                        })
                                    }
                                />
                            </label>
                        </div>
                    )}
                    {(error || form.errors.photo) && (
                        <p role="alert" className="profile-photo-error">
                            {error || form.errors.photo}
                        </p>
                    )}
                    <div className="profile-photo-actions">
                        {user.avatar && (
                            <Button
                                type="button"
                                variant="destructive"
                                disabled={busy}
                                onClick={remove}
                            >
                                <Trash2 size={15} />
                                Remove Photo
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => changeOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={!image || busy || loading || !!error}
                            onClick={save}
                        >
                            {busy ? 'Saving…' : 'Save Photo'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
