
"use client";

import { useState } from 'react';
import Image from 'next/image';
import { type GenerateStoryAssetsOutput } from '@/ai/schemas';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, FileArchive, Loader2 } from 'lucide-react';
import JSZip from 'jszip';
import { useToast } from '@/hooks/use-toast';

interface AssetDownloaderProps {
  storyAssets: GenerateStoryAssetsOutput;
}

// Helper to convert data URI to blob
const dataURItoBlob = (dataURI: string) => {
    const byteString = atob(dataURI.split(',')[1]);
    const mimeString = dataURI.split(',')[0].split(':')[1].split(';')[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mimeString });
};

export function AssetDownloader({ storyAssets }: AssetDownloaderProps) {
    const [isZipping, setIsZipping] = useState(false);
    const { toast } = useToast();

    const handleDownloadZip = async () => {
        setIsZipping(true);
        toast({ title: 'Preparing your assets...', description: 'Creating a ZIP file of all images and audio.' });
        try {
            const zip = new JSZip();

            // Add images to a 'images' folder in the zip
            const imgFolder = zip.folder("images");
            if (imgFolder) {
                storyAssets.scenesWithImages.forEach((scene, index) => {
                    const sceneNumber = String(scene.sceneNumber).padStart(3, '0');
                    const fileExtension = scene.imageDataUri.split(';')[0].split('/')[1];
                    const fileName = `scene_${sceneNumber}.${fileExtension}`;
                    imgFolder.file(fileName, dataURItoBlob(scene.imageDataUri));
                });
            }

            // Add audio file to the root
            if (storyAssets.audioDataUri) {
                const audioExtension = storyAssets.audioDataUri.split(';')[0].split('/')[1];
                zip.file(`voice_over.${audioExtension}`, dataURItoBlob(storyAssets.audioDataUri));
            }

            // Generate and trigger download
            const content = await zip.generateAsync({ type: "blob" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(content);
            const storyTitleSlug = storyAssets.script.storyTitle.toLowerCase().replace(/\s+/g, '_');
            link.download = `${storyTitleSlug}_assets.zip`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast({ title: 'Download Started!', description: 'Your assets are being downloaded as a ZIP file.' });
        } catch (error) {
            console.error("Failed to create ZIP file:", error);
            toast({
                variant: 'destructive',
                title: 'ZIP Creation Failed',
                description: 'Could not create the ZIP file. Please try downloading assets individually.',
            });
        } finally {
            setIsZipping(false);
        }
    };

    const handleDownloadIndividual = (dataUri: string, defaultName: string) => {
        const link = document.createElement('a');
        link.href = dataUri;
        link.download = defaultName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <Card className="w-full max-w-lg mx-auto shadow-lg mt-8">
            <CardHeader>
                <div className="flex items-center gap-3">
                    <Download className="h-8 w-8 text-primary" />
                    <CardTitle className="text-3xl">Download Your Assets</CardTitle>
                </div>
                <CardDescription>
                    Here are all the generated assets for your story. Download them to use in your favorite animation or video editing software.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div>
                    <Button onClick={handleDownloadZip} disabled={isZipping} className="w-full text-lg">
                        {isZipping ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <FileArchive className="mr-2 h-5 w-5" />}
                        {isZipping ? 'Zipping...' : 'Download All as .ZIP'}
                    </Button>
                </div>
                
                <div className="space-y-4">
                    <h4 className="text-xl font-semibold">Individual Assets</h4>
                    
                    {/* Audio Asset */}
                    {storyAssets.audioDataUri && (
                        <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/50">
                            <p className="font-medium">Full Voice-Over (.wav)</p>
                            <Button variant="outline" size="sm" onClick={() => handleDownloadIndividual(storyAssets.audioDataUri!, 'voice_over.wav')}>
                                <Download className="mr-2 h-4 w-4" /> Download
                            </Button>
                        </div>
                    )}

                    {/* Image Assets */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {storyAssets.scenesWithImages.map((scene, index) => (
                            <div key={scene.sceneNumber} className="relative group border rounded-lg p-2 space-y-2">
                                <Image
                                    src={scene.imageDataUri}
                                    alt={`Scene ${scene.sceneNumber}`}
                                    width={150}
                                    height={150}
                                    className="rounded-md aspect-square object-cover w-full"
                                />
                                <p className="text-sm font-medium text-center truncate">Scene {scene.sceneNumber}</p>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    className="w-full"
                                    onClick={() => {
                                        const ext = scene.imageDataUri.split(';')[0].split('/')[1];
                                        handleDownloadIndividual(scene.imageDataUri, `scene_${String(scene.sceneNumber).padStart(3, '0')}.${ext}`);
                                    }}
                                >
                                    <Download className="mr-2 h-4 w-4" /> Download
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
