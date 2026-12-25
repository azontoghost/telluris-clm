import { GoogleGenAI } from '@google/genai';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { ConformalComplianceResult, InverseDesignResult } from '../models/novelDecisionEngine';

export interface CopilotContext {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  conformal: ConformalComplianceResult;
  inverse: InverseDesignResult;
  cvarDirectCost: number;
  cvar95: number;
  savingsPct: number;
}

export interface CopilotResponse {
  mode: 'gemini-live' | 'local-synthesizer';
  answer: string;
  groundedMetrics: string[];
}

function buildLocalGroundedResponse(question: string, ctx: CopilotContext): CopilotResponse {
  const q = question.toLowerCase();
  const metrics = [
    `${ctx.site.code} (${ctx.site.analyte})`,
    `Jurisdiction: ${ctx.jurisdiction.frameworkCode}`,
    `Conformal Cov: ${(ctx.conformal.conformalEmpiricalCoverage * 100).toFixed(1)}% vs ½-LOR ${(ctx.conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}%`,
    `CVaR95: ${ctx.cvar95.toFixed(0)} ${ctx.jurisdiction.currency} (${ctx.savingsPct.toFixed(1)}% savings)`,
    `Inverse Vector: γ*=${ctx.inverse.solvedGamma.toFixed(2)}, ε*=${ctx.inverse.solvedWassersteinRadius.toFixed(2)}, T_cut*=${ctx.inverse.solvedCutoffYear} yr`,
  ];

  if (q.includes('variance') || q.includes('letter') || q.includes('memo')) {
    return {
      mode: 'local-synthesizer',
      groundedMetrics: metrics,
      answer: [
        `STATUTORY VARIANCE MEMORANDUM — ${ctx.site.code} (${ctx.site.name})`,
        `Framework: ${ctx.jurisdiction.name} (${ctx.jurisdiction.frameworkCode}) | Receipt: ${ctx.receipt}`,
        ``,
        `1. Censoring & Distribution-Free Compliance Proof:`,
        `Under ${(ctx.conformal.censoringFraction * 100).toFixed(0)}% left-censoring and heavy-tailed shocks (ν=${ctx.conformal.heavyTailDf.toFixed(1)}), naïve ½-LOR substitution under-covers at ${(ctx.conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}%. Split-conformal calibration restores empirical coverage to ${(ctx.conformal.conformalEmpiricalCoverage * 100).toFixed(1)}% (status: ${ctx.conformal.certificationStatus}).`,
        ``,
        `2. Beneficial Reuse & Tail-Risk Pricing:`,
        `DRO-CVaR routing achieves ${ctx.savingsPct.toFixed(1)}% direct cost savings relative to binary landfilling while bounding 95% tail clawback liability at ${ctx.cvar95.toFixed(0)} ${ctx.jurisdiction.currency}.`,
        ``,
        `3. Recommended Engineering Specification:`,
        `Adopt γ*=${ctx.inverse.solvedGamma.toFixed(2)}, Wasserstein radius ε*=${ctx.inverse.solvedWassersteinRadius.toFixed(2)}, PRB attenuation ${ctx.inverse.solvedPrbAttenuationPct}%, +${ctx.inverse.solvedAdditionalWells} EVSI monitoring wells, and active remediation cutoff T_cut*=${ctx.inverse.solvedCutoffYear} years (binding constraint: ${ctx.inverse.bindingConstraint}).`,
      ].join('\n'),
    };
  }

  if (q.includes('conformal') || q.includes('lor') || q.includes('coverage')) {
    return {
      mode: 'local-synthesizer',
      groundedMetrics: metrics,
      answer: `For ${ctx.site.code} (${ctx.site.analyte}) under ${ctx.jurisdiction.shortName}, split-conformal calibration achieves ${(ctx.conformal.conformalEmpiricalCoverage * 100).toFixed(1)}% out-of-sample coverage at the ${(ctx.conformal.targetCoverage * 100).toFixed(0)}% nominal target, whereas ½-LOR substitution drops to ${(ctx.conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}% due to left-censoring (${(ctx.conformal.censoringFraction * 100).toFixed(0)}%) and Student-t tail shocks (ν=${ctx.conformal.heavyTailDf.toFixed(1)}).`,
    };
  }

  return {
    mode: 'local-synthesizer',
    groundedMetrics: metrics,
    answer: `Grounded synthesis for ${ctx.site.code} under ${ctx.jurisdiction.frameworkCode}: Optimal beneficial reuse reduces cost by ${ctx.savingsPct.toFixed(1)}% (direct cost ${ctx.cvarDirectCost.toFixed(0)} ${ctx.jurisdiction.currency}, CVaR₉₅ ${ctx.cvar95.toFixed(0)} ${ctx.jurisdiction.currency}). The inverse-design solver identifies γ*=${ctx.inverse.solvedGamma.toFixed(2)}, PRB attenuation=${ctx.inverse.solvedPrbAttenuationPct}%, and cutoff T*=${ctx.inverse.solvedCutoffYear} yr with binding constraint "${ctx.inverse.bindingConstraint}" (${ctx.inverse.feasibility}).`,
  };
}

export async function queryGroundedCopilot(
  question: string,
  ctx: CopilotContext
): Promise<CopilotResponse> {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const apiKey = env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    return buildLocalGroundedResponse(question, ctx);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are the Telluris CLM scientific & regulatory decision copilot. Answer concisely and strictly using ONLY the grounded numerical metrics below—never invent numbers.
Site: ${ctx.site.code} (${ctx.site.name}, ${ctx.site.analyte})
Jurisdiction: ${ctx.jurisdiction.name} (${ctx.jurisdiction.frameworkCode})
Receipt: ${ctx.receipt}
Conformal Coverage: ${(ctx.conformal.conformalEmpiricalCoverage * 100).toFixed(1)}% vs 1/2-LOR ${(ctx.conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}% (status: ${ctx.conformal.certificationStatus})
CVaR Direct Cost: ${ctx.cvarDirectCost.toFixed(1)} ${ctx.jurisdiction.currency}, CVaR95: ${ctx.cvar95.toFixed(1)} ${ctx.jurisdiction.currency}, Savings: ${ctx.savingsPct.toFixed(1)}%
Inverse Design: feasibility=${ctx.inverse.feasibility}, binding=${ctx.inverse.bindingConstraint}, gamma*=${ctx.inverse.solvedGamma}, eps*=${ctx.inverse.solvedWassersteinRadius}, PRB=${ctx.inverse.solvedPrbAttenuationPct}%, wells=+${ctx.inverse.solvedAdditionalWells}, T_cut=${ctx.inverse.solvedCutoffYear} yr.

User Question: ${question}`;

    const resp = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    const text = resp.text?.trim();
    if (!text) throw new Error('Empty response');
    return {
      mode: 'gemini-live',
      answer: text,
      groundedMetrics: buildLocalGroundedResponse(question, ctx).groundedMetrics,
    };
  } catch {
    return buildLocalGroundedResponse(question, ctx);
  }
}
