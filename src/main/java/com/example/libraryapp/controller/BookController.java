package com.example.libraryapp.controller;

import com.example.libraryapp.entity.Book;
import com.example.libraryapp.service.AuthorService;
import com.example.libraryapp.service.BookService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/books")
@RequiredArgsConstructor
public class BookController {

    private static final Logger log = LoggerFactory.getLogger(BookController.class);

    private final BookService bookService;
    private final AuthorService authorService;

    @GetMapping
    public String listBooks(Model model) {
        model.addAttribute("books", bookService.findAll());
        return "book/list";
    }

    @GetMapping("/new")
    public String showCreateForm(Model model) {
        model.addAttribute("book", new Book());
        model.addAttribute("authors", authorService.findAll());
        return "book/form";
    }

    @GetMapping("/edit/{id}")
    public String showEditForm(@PathVariable Long id, Model model) {
        Book book = bookService.findById(id);
        model.addAttribute("book", book);
        model.addAttribute("authors", authorService.findAll());
        return "book/form";
    }

    @PostMapping("/save")
    public String saveBook(@Valid @ModelAttribute Book book,
                           BindingResult result,
                           RedirectAttributes ra,
                           Model model,
                           HttpServletRequest request) {

        // Debug logging for Codespaces URL issues
        log.info(">>> saveBook CALLED");
        log.info("Request URL  = {}", request.getRequestURL());
        log.info("Query String = {}", request.getQueryString());
        log.info("Remote Addr  = {}", request.getRemoteAddr());

        if (result.hasErrors()) {
            model.addAttribute("authors", authorService.findAll());
            log.warn("Validation errors: {}", result.getAllErrors());
            return "book/form";
        }

        bookService.save(book);
        ra.addFlashAttribute("message", "Book saved successfully!");

        // Use a safe relative redirect to avoid host/port rewriting issues in Codespaces/GitHub.dev
        log.info("Redirecting to /books");
        return "redirect:/books";
    }

    @GetMapping("/delete/{id}")
    public String deleteBook(@PathVariable Long id,
                             RedirectAttributes ra,
                             HttpServletRequest request) {

        log.info(">>> deleteBook CALLED: id={}", id);
        bookService.deleteById(id);
        ra.addFlashAttribute("message", "Book deleted successfully!");

        // Use a safe relative redirect to avoid host/port rewriting issues in Codespaces/GitHub.dev
        log.info("Redirecting to /books");
        return "redirect:/books";
    }
}
