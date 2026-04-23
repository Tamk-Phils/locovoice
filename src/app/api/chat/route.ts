import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'edge';

export async function POST(req: NextRequest) {
  try {
    const { messages, model = 'gemma:2b', personality = 'precise' } = await req.json();

    let personalityPrompt = 'Keep responses concise, professional yet conversational.';
    if (personality === 'creative') {
      personalityPrompt = 'Be imaginative, poetic, and expansive in your responses. Use metaphors and creative analogies.';
    } else if (personality === 'witty') {
      personalityPrompt = 'Be sharp, humorous, and slightly sarcastic. Use clever wordplay and keep it entertaining.';
    } else if (personality === 'precise') {
      personalityPrompt = 'Be extremely factual, structured, and logical. Use bullet points and focus on technical accuracy.';
    }

    const systemMessage = {
      role: 'system',
      content:
        `You are Loco, a highly sophisticated, fast, and local AI assistant. Your current cognitive mode is: ${personality.toUpperCase()}. ` +
        'When asked your name, always say your name is Loco. ' +
        personalityPrompt,
    };

    const response = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [systemMessage, ...messages],
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return NextResponse.json({ error: error.error || 'Failed to fetch from Ollama' }, { status: response.status });
    }

    // Return the stream directly to the client
    return new Response(response.body, {
      headers: {
        'Content-Type': 'application/x-ndjson',
      },
    });
  } catch (error: any) {
    console.error('Error in chat route:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
