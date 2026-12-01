import type { IImageProvider, ImageGenerationRequest, ImageGenerationResult } from '../../core/types';

export class MockImageProvider implements IImageProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    const topic = request.prompt.slice(0, 40);
    // Create an inline SVG data URI representing a futuristic study blueprint
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <rect width="100%" height="100%" fill="#0a0d18"/>
      <circle cx="400" cy="300" r="180" fill="none" stroke="#6366f1" stroke-width="3" stroke-dasharray="8 4" opacity="0.6"/>
      <circle cx="400" cy="300" r="90" fill="#4f46e5" opacity="0.2"/>
      <circle cx="400" cy="300" r="30" fill="#a855f7" opacity="0.8"/>
      <line x1="200" y1="300" x2="600" y2="300" stroke="#38bdf8" stroke-width="2" opacity="0.4"/>
      <line x1="400" y1="100" x2="400" y2="500" stroke="#38bdf8" stroke-width="2" opacity="0.4"/>
      <text x="400" y="305" fill="#ffffff" font-family="system-ui, sans-serif" font-size="14" text-anchor="middle" font-weight="bold">StudyAI Diagram</text>
      <text x="400" y="550" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="16" text-anchor="middle">${topic}</text>
    </svg>`;

    const base64 = Buffer.from(svg).toString('base64');
    const imageUrl = `data:image/svg+xml;base64,${base64}`;

    return {
      imageUrl,
      mimeType: 'image/svg+xml',
      provider: 'mock',
      prompt: request.prompt,
      revisedPrompt: `[Offline Diagram Blueprint] ${request.prompt}`,
    };
  }
}
