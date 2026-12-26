import {
  askMatchQuestion,
  getMatchAIOverview,
} from '../services/aiMatchService.js'

export async function askAboutMatch(req, res, next) {
  try {
    const result = await askMatchQuestion({
      userId: req.userId,
      matchId: req.params.id,
      question: req.body?.question,
    })
    if (result.message) return res.status(result.status).json({ message: result.message })
    res.status(result.status).json({ answer: result.answer })
  } catch (error) { next(error) }
}

export async function getMatchAI(req, res, next) {
  try {
    const overview = await getMatchAIOverview(req.params.id)
    if (!overview) return res.status(404).json({ message: 'Match not found' })
    res.json(overview)
  } catch (error) { next(error) }
}
